using System.Data;
using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

/// <summary>Cashier workflow: active bills, finalization (locks the bill), payment, and opening a new table session.</summary>
public sealed class BillingService(AppDbContext db, ISettingsService settingsService, RestaurantClock clock, ILogger<BillingService> logger) : IBillingService
{
    public static decimal EstimateGrandTotal(decimal subtotal, decimal taxPercent) =>
        subtotal + Money.Round(subtotal * taxPercent / 100m);

    public Task<IReadOnlyList<ActiveBillDto>> GetActiveAsync(CancellationToken ct = default) =>
        ListAsync(db.Bills.Where(b => b.Status == BillStatus.Open || b.Status == BillStatus.Finalized), ct);

    public Task<IReadOnlyList<ActiveBillDto>> GetTodayAsync(CancellationToken ct = default)
    {
        var dayStart = clock.StartOfDayUtc(clock.Today);
        return ListAsync(db.Bills.Where(b => b.Status == BillStatus.Open || b.Status == BillStatus.Finalized
                                             || (b.Status == BillStatus.Closed && b.ClosedAt >= dayStart)), ct);
    }

    /// <summary>Bills still in progress first (by table), then finished ones, latest first.</summary>
    private async Task<IReadOnlyList<ActiveBillDto>> ListAsync(IQueryable<Bill> bills, CancellationToken ct)
    {
        var taxPercent = (await settingsService.GetEntityAsync(ct)).TaxPercent;

        var rows = await bills.AsNoTracking()
            .OrderBy(b => b.Status == BillStatus.Closed).ThenBy(b => b.Status == BillStatus.Closed ? 0 : b.TableNumber)
            .ThenByDescending(b => b.ClosedAt)
            .Select(b => new
            {
                b.Id, b.BillNumber, b.RestaurantTableId, b.TableNumber, TableName = b.Table.Name, b.Status, b.PaymentStatus,
                b.OpenedAt, b.FinalizedAt, b.Subtotal, b.GrandTotal,
                LastOrderAt = b.Orders.Where(o => o.Status == OrderStatus.Placed).Max(o => (DateTime?)o.PlacedAt),
                OrderCount = b.Orders.Count(o => o.Status == OrderStatus.Placed),
                ItemCount = b.Orders.Where(o => o.Status == OrderStatus.Placed).Sum(o => (int?)o.TotalQuantity) ?? 0,
                PreparingCount = b.Orders.Count(o => o.Status == OrderStatus.Placed && o.KitchenStatus < KitchenStatus.Ready)
            })
            .ToListAsync(ct);

        return rows.Select(r =>
        {
            var open = r.Status == BillStatus.Open;
            return new ActiveBillDto(r.Id, r.BillNumber, r.RestaurantTableId, r.TableNumber, r.TableName, r.Status, r.PaymentStatus,
                r.OpenedAt, r.FinalizedAt, r.LastOrderAt, r.OrderCount, r.ItemCount, r.Subtotal,
                open ? EstimateGrandTotal(r.Subtotal, taxPercent) : r.GrandTotal, open, r.PreparingCount);
        }).ToList();
    }

    public async Task<BillDto> GetAsync(int id, CancellationToken ct = default)
    {
        var bill = await db.Bills.AsNoTracking()
            .Include(b => b.Table)
            .Include(b => b.Items)
            .Include(b => b.Orders).ThenInclude(o => o.Items)
            .AsSplitQuery()
            .FirstOrDefaultAsync(b => b.Id == id, ct) ?? throw AppException.NotFound("Bill not found.");

        var settings = await settingsService.GetEntityAsync(ct);
        return ToDto(bill, settings);
    }

    public async Task<ReceiptDto> GetReceiptAsync(int id, CancellationToken ct = default)
    {
        var bill = await GetAsync(id, ct);
        var settings = await settingsService.GetEntityAsync(ct);
        return new ReceiptDto(SettingsService.ToPublic(settings), settings.TaxRegistrationNumber, settings.ReceiptFooter, bill);
    }

    /// <summary>
    /// Finalizes the bill: computes totals, snapshots combined lines, assigns a bill number and locks the bill.
    /// Persisted in a transaction under the table lock, BEFORE the client opens the print dialog.
    /// </summary>
    public async Task<BillDto> FinalizeAsync(int id, FinalizeBillRequest req, CancellationToken ct = default)
    {
        if (req.PaymentMethod is PaymentMethod pm && !Enum.IsDefined(pm)) throw AppException.BadRequest("Invalid payment method.");
        if (!Money.HasAtMostTwoDecimals(req.DiscountValue)) throw AppException.BadRequest("Discount can have at most 2 decimal places.");
        if (req.CloseSession && req.PaymentMethod is null) throw AppException.BadRequest("Choose how the bill was paid.");

        var tableId = await TableIdOfAsync(id, ct);

        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
        {
            await TableLock.AcquireAsync(db, tableId, ct);

            var bill = await db.Bills
                .Include(b => b.Orders.Where(o => o.Status == OrderStatus.Placed)).ThenInclude(o => o.Items)
                .FirstAsync(b => b.Id == id, ct);

            if (bill.Status != BillStatus.Open)
                throw AppException.Conflict("This bill has already been finalized.", "bill_not_open");

            if (!string.IsNullOrEmpty(req.ExpectedVersion) && req.ExpectedVersion != Convert.ToBase64String(bill.RowVersion))
                throw AppException.Conflict(
                    "New orders were added to this bill while you were reviewing it. Please review the updated bill and finalize again.",
                    "bill_changed");

            if (bill.Orders.Count == 0)
                throw AppException.Conflict("This bill has no orders to finalize. Void it instead.", "bill_empty");

            // The bill can be printed only once the kitchen has ticked every order ready. Checked under the table lock,
            // which ordering and the kitchen's ready/undo also take, so the answer can't change before the commit.
            var preparing = bill.Orders.Count(o => o.KitchenStatus < KitchenStatus.Ready);
            if (preparing > 0)
                throw AppException.Conflict(
                    preparing == 1
                        ? "1 order on this bill is still being prepared. The kitchen must mark it ready before the bill can be printed."
                        : $"{preparing} orders on this bill are still being prepared. The kitchen must mark them ready before the bill can be printed.",
                    "orders_not_ready");

            var lines = CombineLines(bill.Orders);
            var subtotal = lines.Sum(l => l.LineTotal);

            decimal? discountPercent = null;
            decimal discountAmount;
            switch (req.DiscountType)
            {
                case DiscountType.None:
                    discountAmount = 0;
                    break;
                case DiscountType.Percent:
                    if (req.DiscountValue > 100) throw AppException.BadRequest("Discount percentage cannot exceed 100%.");
                    discountPercent = req.DiscountValue;
                    discountAmount = Money.Round(subtotal * req.DiscountValue / 100m);
                    break;
                case DiscountType.Amount:
                    if (req.DiscountValue > subtotal) throw AppException.BadRequest("Discount cannot be more than the subtotal.");
                    discountAmount = req.DiscountValue;
                    break;
                default:
                    throw AppException.BadRequest("Invalid discount type.");
            }

            var settings = await settingsService.GetEntityAsync(ct);
            var taxable = subtotal - discountAmount;
            var tax = Money.Round(taxable * settings.TaxPercent / 100m);

            var sequence = (await db.Database
                .SqlQueryRaw<int>($"SELECT NEXT VALUE FOR [{AppDbContext.BillNumberSequence}] AS [Value]")
                .ToListAsync(ct)).Single();

            var now = clock.UtcNow;
            bill.BillNumber = $"INV-{sequence:D6}";
            bill.Status = BillStatus.Finalized;
            bill.FinalizedAt = now;
            bill.Subtotal = subtotal;
            bill.DiscountPercent = discountPercent;
            bill.DiscountAmount = discountAmount;
            bill.TaxPercent = settings.TaxPercent;
            bill.TaxAmount = tax;
            bill.GrandTotal = taxable + tax;

            foreach (var l in lines)
            {
                bill.Items.Add(new BillItem
                {
                    MenuItemId = l.MenuItemId,
                    ItemName = l.ItemName,
                    UnitPrice = l.UnitPrice,
                    Quantity = l.Quantity,
                    LineTotal = l.LineTotal
                });
            }

            if (req.PaymentMethod is PaymentMethod method)
            {
                bill.PaymentStatus = PaymentStatus.Paid;
                bill.PaymentMethod = method;
                bill.PaidAt = now;
            }

            if (req.CloseSession)
            {
                bill.Status = BillStatus.Closed;
                bill.ClosedAt = now;
                MarkServed(bill.Orders, now);
            }

            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);

            logger.LogInformation("Bill {BillNumber} finalized for table {Table}: {Total}", bill.BillNumber, bill.TableNumber, bill.GrandTotal);
        }

        db.ChangeTracker.Clear();
        return await GetAsync(id, ct);
    }

    public async Task<BillDto> MarkPaidAsync(int id, PaymentMethod method, CancellationToken ct = default)
    {
        if (!Enum.IsDefined(method)) throw AppException.BadRequest("Invalid payment method.");
        var tableId = await TableIdOfAsync(id, ct);

        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
        {
            await TableLock.AcquireAsync(db, tableId, ct);
            var bill = await db.Bills.FirstAsync(b => b.Id == id, ct);

            if (bill.Status == BillStatus.Open) throw AppException.Conflict("Finalize the bill before recording payment.", "bill_not_finalized");
            if (bill.Status == BillStatus.Voided) throw AppException.Conflict("This bill was voided.", "bill_voided");
            if (bill.PaymentStatus == PaymentStatus.Paid) throw AppException.Conflict("This bill is already marked as paid.", "bill_already_paid");

            bill.PaymentStatus = PaymentStatus.Paid;
            bill.PaymentMethod = method;
            bill.PaidAt = clock.UtcNow;
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        db.ChangeTracker.Clear();
        return await GetAsync(id, ct);
    }

    /// <summary>
    /// "Open new session": ends a finalized (and paid) bill so the table becomes Available and can accept orders again.
    /// This explicit staff action is required after every finalization.
    /// </summary>
    public async Task<BillDto> CloseAsync(int id, CloseBillRequest req, CancellationToken ct = default)
    {
        var tableId = await TableIdOfAsync(id, ct);

        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
        {
            await TableLock.AcquireAsync(db, tableId, ct);
            var bill = await db.Bills.Include(b => b.Orders.Where(o => o.Status == OrderStatus.Placed)).FirstAsync(b => b.Id == id, ct);

            if (bill.Status != BillStatus.Finalized)
                throw AppException.Conflict(bill.Status == BillStatus.Open
                    ? "Finalize the bill before opening a new session for this table."
                    : "This bill is already closed.", "bill_not_finalized");

            var now = clock.UtcNow;
            if (bill.PaymentStatus == PaymentStatus.Unpaid)
            {
                if (req.PaymentMethod is not PaymentMethod method || !Enum.IsDefined(method))
                    throw AppException.Conflict("This bill is unpaid. Record the payment before opening a new session.", "bill_unpaid");
                bill.PaymentStatus = PaymentStatus.Paid;
                bill.PaymentMethod = method;
                bill.PaidAt = now;
            }

            bill.Status = BillStatus.Closed;
            bill.ClosedAt = now;
            MarkServed(bill.Orders, now);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        db.ChangeTracker.Clear();
        return await GetAsync(id, ct);
    }

    /// <summary>Discards an open bill whose orders were all cancelled, freeing the table.</summary>
    public async Task<BillDto> VoidAsync(int id, CancellationToken ct = default)
    {
        var tableId = await TableIdOfAsync(id, ct);

        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
        {
            await TableLock.AcquireAsync(db, tableId, ct);
            var bill = await db.Bills.FirstAsync(b => b.Id == id, ct);
            if (bill.Status != BillStatus.Open) throw AppException.Conflict("Only open bills can be voided.", "bill_not_open");
            if (await db.Orders.AnyAsync(o => o.BillId == id && o.Status == OrderStatus.Placed, ct))
                throw AppException.Conflict("Cancel all orders on this bill before voiding it.", "bill_has_orders");

            bill.Status = BillStatus.Voided;
            bill.Subtotal = 0;
            bill.ClosedAt = clock.UtcNow;
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        db.ChangeTracker.Clear();
        return await GetAsync(id, ct);
    }

    public async Task<PagedResult<BillHistoryDto>> HistoryAsync(BillHistoryQuery q, CancellationToken ct = default)
    {
        var query = FinalizedBillsQuery(q.From, q.To, q.TableId);
        if (!string.IsNullOrWhiteSpace(q.Search))
        {
            var term = q.Search.Trim();
            query = int.TryParse(term, out var n)
                ? query.Where(b => b.TableNumber == n || b.BillNumber!.Contains(term))
                : query.Where(b => b.BillNumber!.Contains(term));
        }

        var total = await query.CountAsync(ct);
        var items = await query
            .OrderByDescending(b => b.FinalizedAt)
            .Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)
            .Select(HistoryProjection())
            .ToListAsync(ct);
        return new PagedResult<BillHistoryDto>(items, total, q.Page, q.PageSize);
    }

    public IQueryable<Bill> FinalizedBillsQuery(DateOnly? from, DateOnly? to, int? tableId)
    {
        var query = db.Bills.AsNoTracking().Where(b => b.Status == BillStatus.Finalized || b.Status == BillStatus.Closed);
        if (from is DateOnly f)
        {
            var fromUtc = clock.StartOfDayUtc(f);
            query = query.Where(b => b.FinalizedAt >= fromUtc);
        }
        if (to is DateOnly t)
        {
            var toUtc = clock.StartOfDayUtc(t.AddDays(1));
            query = query.Where(b => b.FinalizedAt < toUtc);
        }
        if (tableId is int id) query = query.Where(b => b.RestaurantTableId == id);
        return query;
    }

    internal static System.Linq.Expressions.Expression<Func<Bill, BillHistoryDto>> HistoryProjection() => b =>
        new BillHistoryDto(b.Id, b.BillNumber, b.RestaurantTableId, b.TableNumber, b.Table.Name, b.Status, b.PaymentStatus,
            b.PaymentMethod, b.OpenedAt, b.FinalizedAt, b.ClosedAt,
            b.Orders.Count(o => o.Status == OrderStatus.Placed), b.Subtotal, b.DiscountAmount, b.TaxAmount, b.GrandTotal);

    /// <summary>
    /// The guests have paid and left, so nothing on a closed bill is still on its way: orders the waiter never ticked
    /// are recorded as served instead of staying "ready" in the order history for ever.
    /// </summary>
    private static void MarkServed(IEnumerable<Order> placedOrders, DateTime now)
    {
        foreach (var order in placedOrders.Where(o => o.KitchenStatus != KitchenStatus.Served))
        {
            order.KitchenStatus = KitchenStatus.Served;
            order.ReadyAt ??= now;
            order.ServedAt = now;
        }
    }

    private async Task<int> TableIdOfAsync(int billId, CancellationToken ct) =>
        await db.Bills.Where(b => b.Id == billId).Select(b => (int?)b.RestaurantTableId).FirstOrDefaultAsync(ct)
        ?? throw AppException.NotFound("Bill not found.");

    /// <summary>Same item at the same unit price → one line with combined quantity (individual orders are kept separately).</summary>
    private static List<BillLineDto> CombineLines(IEnumerable<Order> placedOrders) =>
        placedOrders
            .OrderBy(o => o.PlacedAt)
            .SelectMany(o => o.Items.OrderBy(i => i.Id).Select(i => (Order: o, Item: i)))
            .GroupBy(x => (x.Item.MenuItemId, x.Item.ItemName, x.Item.UnitPrice))
            .Select(g => new BillLineDto(
                g.Key.MenuItemId, g.Key.ItemName, g.Key.UnitPrice,
                g.Sum(x => x.Item.Quantity), g.Sum(x => x.Item.LineTotal),
                g.Select(x => x.Order.Id).Distinct().Count()))
            .ToList();

    private static BillDto ToDto(Bill bill, RestaurantSettings settings)
    {
        var placed = bill.Orders.Where(o => o.Status == OrderStatus.Placed).ToList();
        var isEstimate = bill.Status == BillStatus.Open;

        IReadOnlyList<BillLineDto> lines;
        decimal subtotal, discount, taxPercent, tax, grand;
        decimal? discountPercent;

        if (isEstimate || bill.Status == BillStatus.Voided)
        {
            lines = CombineLines(placed);
            subtotal = lines.Sum(l => l.LineTotal);
            discount = 0;
            discountPercent = null;
            taxPercent = settings.TaxPercent;
            tax = Money.Round(subtotal * taxPercent / 100m);
            grand = subtotal + tax;
        }
        else
        {
            var orderCounts = CombineLines(placed).ToDictionary(l => (l.MenuItemId, l.ItemName, l.UnitPrice), l => l.OrderCount);
            lines = bill.Items.OrderBy(i => i.Id)
                .Select(i => new BillLineDto(i.MenuItemId, i.ItemName, i.UnitPrice, i.Quantity, i.LineTotal,
                    orderCounts.GetValueOrDefault((i.MenuItemId, i.ItemName, i.UnitPrice), 1)))
                .ToList();
            subtotal = bill.Subtotal;
            discount = bill.DiscountAmount;
            discountPercent = bill.DiscountPercent;
            taxPercent = bill.TaxPercent;
            tax = bill.TaxAmount;
            grand = bill.GrandTotal;
        }

        var orders = bill.Orders.OrderBy(o => o.PlacedAt)
            .Select(o =>
            {
                o.Bill = bill;
                return OrderService.ToDto(o);
            })
            .ToList();

        return new BillDto(bill.Id, bill.BillNumber, bill.RestaurantTableId, bill.TableNumber, bill.Table?.Name,
            bill.Status, bill.PaymentStatus, bill.PaymentMethod, bill.OpenedAt, bill.FinalizedAt, bill.PaidAt, bill.ClosedAt,
            subtotal, discountPercent, discount, taxPercent, settings.TaxLabel, tax, grand, isEstimate,
            Convert.ToBase64String(bill.RowVersion), lines, orders);
    }
}
