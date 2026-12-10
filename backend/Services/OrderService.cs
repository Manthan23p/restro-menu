using System.Data;
using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

public sealed class OrderService(AppDbContext db, RestaurantClock clock, ILogger<OrderService> logger) : IOrderService
{
    private const string ReferenceAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L confusion

    /// <summary>
    /// Places a customer order and attaches it to the table's active bill (creating the bill if the table is free).
    /// Runs under the per-table lock so it can never interleave with bill finalization.
    /// </summary>
    public async Task<OrderConfirmationDto> PlaceOrderAsync(PlaceOrderRequest req, CancellationToken ct = default)
    {
        // Merge duplicate lines for the same item.
        var lines = req.Items
            .GroupBy(i => i.MenuItemId)
            .Select(g => (MenuItemId: g.Key, Quantity: g.Sum(x => x.Quantity)))
            .ToList();
        if (lines.Any(l => l.Quantity is < 1 or > 100))
            throw AppException.BadRequest("Quantity for each item must be between 1 and 100.");

        if (req.ClientRequestId is Guid early && await FindConfirmationByRequestIdAsync(early, ct) is { } duplicate)
            return duplicate;

        // The table comes only from the QR code's token: a customer can't order for a table they are not sitting at.
        if (!AccessTokens.IsWellFormed(req.TableToken)) throw TableService.TableNotFound();
        var tableId = await db.RestaurantTables
            .Where(t => t.AccessToken == req.TableToken && !t.IsDeleted)
            .Select(t => (int?)t.Id)
            .FirstOrDefaultAsync(ct) ?? throw TableService.TableNotFound();

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await TableLock.AcquireAsync(db, tableId, ct);

        // Re-check idempotency inside the lock (a concurrent retry may have just committed).
        if (req.ClientRequestId is Guid rid && await FindConfirmationByRequestIdAsync(rid, ct) is { } existing)
            return existing;

        // Re-read under the lock: the QR code may have been regenerated or the table deleted a moment ago.
        var table = await db.RestaurantTables.FirstOrDefaultAsync(t => t.Id == tableId && t.AccessToken == req.TableToken && !t.IsDeleted, ct)
            ?? throw TableService.TableNotFound();
        if (!table.IsActive)
            throw AppException.Conflict($"Table {table.TableNumber} is not accepting orders right now. Please contact restaurant staff.", "table_inactive");

        var bill = await db.Bills.FirstOrDefaultAsync(
            b => b.RestaurantTableId == table.Id && (b.Status == BillStatus.Open || b.Status == BillStatus.Finalized), ct);

        if (bill is { Status: BillStatus.Finalized })
            throw AppException.Conflict(
                $"The bill for Table {table.TableNumber} has already been finalized, so new orders cannot be added. Please contact the restaurant staff.",
                "bill_finalized");

        var ids = lines.Select(l => l.MenuItemId).ToList();
        var menuItems = await db.MenuItems
            .Where(m => ids.Contains(m.Id) && !m.IsDeleted && !m.Category.IsDeleted && m.Category.IsActive)
            .ToDictionaryAsync(m => m.Id, ct);

        var unavailable = lines
            .Where(l => !menuItems.TryGetValue(l.MenuItemId, out var m) || !m.IsAvailable)
            .Select(l => new { l.MenuItemId, Name = menuItems.TryGetValue(l.MenuItemId, out var m) ? m.Name : null })
            .ToList();
        if (unavailable.Count > 0)
        {
            var names = unavailable.Select(u => u.Name).Where(n => n is not null).ToList();
            var message = names.Count > 0
                ? $"Sorry, {string.Join(", ", names)} {(names.Count == 1 ? "is" : "are")} no longer available. Please update your selection."
                : "Some selected items are no longer on the menu. Please update your selection.";
            throw AppException.Conflict(message, "items_unavailable", unavailable.Select(u => u.MenuItemId).ToList());
        }

        var now = clock.UtcNow;
        if (bill is null)
        {
            bill = new Bill
            {
                RestaurantTableId = table.Id,
                TableNumber = table.TableNumber,
                Status = BillStatus.Open,
                OpenedAt = now
            };
            db.Bills.Add(bill);
        }

        var order = new Order
        {
            Bill = bill,
            OrderReference = await GenerateReferenceAsync(ct),
            Status = OrderStatus.Placed,
            KitchenStatus = KitchenStatus.New,
            PlacedAt = now,
            Note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim(),
            ClientRequestId = req.ClientRequestId
        };

        foreach (var (menuItemId, quantity) in lines)
        {
            var m = menuItems[menuItemId];
            // Price snapshot: later menu price changes never affect this order.
            order.Items.Add(new OrderItem
            {
                MenuItemId = m.Id,
                ItemName = m.Name,
                DietType = m.DietType,
                UnitPrice = m.Price,
                Quantity = quantity,
                LineTotal = m.Price * quantity
            });
        }
        order.Subtotal = order.Items.Sum(i => i.LineTotal);
        order.TotalQuantity = order.Items.Sum(i => i.Quantity);
        db.Orders.Add(order);

        // Keep the bill's running subtotal current (this also bumps its rowversion).
        bill.Subtotal += order.Subtotal;

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        logger.LogInformation("Order {Reference} placed for table {Table} (bill {BillId}), amount {Amount}",
            order.OrderReference, table.TableNumber, bill.Id, order.Subtotal);

        var ordersOnBill = await db.Orders.CountAsync(o => o.BillId == bill.Id && o.Status == OrderStatus.Placed, ct);
        return new OrderConfirmationDto(order.OrderReference, order.PlacedAt, table.TableNumber, table.Name,
            order.Subtotal, order.TotalQuantity, order.Items.Select(ToLine).ToList(), ordersOnBill, bill.Subtotal, order.Note);
    }

    public async Task<TableOrdersDto> GetTableOrdersAsync(string tableToken, CancellationToken ct = default)
    {
        if (!AccessTokens.IsWellFormed(tableToken)) throw TableService.TableNotFound();
        var table = await db.RestaurantTables.AsNoTracking()
            .Where(t => t.AccessToken == tableToken && !t.IsDeleted)
            .Select(t => new { t.Id, t.TableNumber, t.Name })
            .FirstOrDefaultAsync(ct) ?? throw TableService.TableNotFound();

        // Only the current bill: once staff open a new session, the next guests at this table start with an empty list.
        var bill = await db.Bills.AsNoTracking()
            .Where(b => b.RestaurantTableId == table.Id && (b.Status == BillStatus.Open || b.Status == BillStatus.Finalized))
            .Include(b => b.Orders).ThenInclude(o => o.Items)
            .AsSplitQuery()
            .FirstOrDefaultAsync(ct);

        if (bill is null) return new TableOrdersDto(table.TableNumber, table.Name, null, null, null, 0, null, []);

        var orders = bill.Orders
            .OrderByDescending(o => o.PlacedAt)
            .Select(o => new TableOrderDto(o.OrderReference, o.Status, o.KitchenStatus, o.PlacedAt, o.Subtotal, o.TotalQuantity, o.Note,
                o.Items.OrderBy(i => i.Id).Select(ToLine).ToList()))
            .ToList();
        return new TableOrdersDto(table.TableNumber, table.Name, bill.Status, bill.PaymentStatus, bill.BillNumber, bill.Subtotal,
            bill.Status == BillStatus.Finalized ? bill.GrandTotal : null, orders);
    }

    public async Task<PagedResult<OrderDto>> ListAsync(OrderQuery q, CancellationToken ct = default)
    {
        var query = db.Orders.AsNoTracking().AsQueryable();

        if (q.From is DateOnly from)
        {
            var fromUtc = clock.StartOfDayUtc(from);
            query = query.Where(o => o.PlacedAt >= fromUtc);
        }
        if (q.To is DateOnly to)
        {
            var toUtc = clock.StartOfDayUtc(to.AddDays(1));
            query = query.Where(o => o.PlacedAt < toUtc);
        }
        if (q.TableId is int tableId) query = query.Where(o => o.Bill.RestaurantTableId == tableId);
        if (q.BillId is int billId) query = query.Where(o => o.BillId == billId);
        if (q.Status is OrderStatus status) query = query.Where(o => o.Status == status);
        if (!string.IsNullOrWhiteSpace(q.Search))
        {
            var term = q.Search.Trim();
            query = int.TryParse(term, out var tableNumber)
                ? query.Where(o => o.Bill.TableNumber == tableNumber || o.OrderReference.Contains(term))
                : query.Where(o => o.OrderReference.Contains(term) || (o.Bill.BillNumber != null && o.Bill.BillNumber.Contains(term)));
        }

        var total = await query.CountAsync(ct);
        var page = await query
            .OrderByDescending(o => o.PlacedAt)
            .Skip((q.Page - 1) * q.PageSize).Take(q.PageSize)
            .Include(o => o.Items).Include(o => o.Bill).ThenInclude(b => b.Table)
            .AsSplitQuery()
            .ToListAsync(ct);

        return new PagedResult<OrderDto>(page.Select(ToDto).ToList(), total, q.Page, q.PageSize);
    }

    public async Task<OrderDto> GetAsync(int id, CancellationToken ct = default)
    {
        var order = await db.Orders.AsNoTracking()
            .Include(o => o.Items).Include(o => o.Bill).ThenInclude(b => b.Table)
            .FirstOrDefaultAsync(o => o.Id == id, ct) ?? throw AppException.NotFound("Order not found.");
        return ToDto(order);
    }

    /// <summary>Staff can cancel an order (e.g. placed by mistake) while its bill is still open.</summary>
    public async Task<OrderDto> CancelAsync(int id, CancellationToken ct = default)
    {
        var tableId = await db.Orders.Where(o => o.Id == id).Select(o => (int?)o.Bill.RestaurantTableId).FirstOrDefaultAsync(ct)
            ?? throw AppException.NotFound("Order not found.");

        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
        {
            await TableLock.AcquireAsync(db, tableId, ct);
            var order = await db.Orders.Include(o => o.Bill).FirstAsync(o => o.Id == id, ct);

            if (order.Status == OrderStatus.Cancelled) throw AppException.Conflict("This order is already cancelled.", "order_cancelled");
            if (order.Bill.Status != BillStatus.Open)
                throw AppException.Conflict("Orders on a finalized bill cannot be cancelled.", "bill_not_open");

            order.Status = OrderStatus.Cancelled;
            order.CancelledAt = clock.UtcNow;
            order.Bill.Subtotal = Math.Max(0, order.Bill.Subtotal - order.Subtotal);

            // The last order on the bill was cancelled: nothing is left to charge, so the bill is voided right away
            // and the table is available again (no empty bill waits for the cashier).
            if (!await db.Orders.AnyAsync(o => o.BillId == order.BillId && o.Id != order.Id && o.Status == OrderStatus.Placed, ct))
            {
                order.Bill.Status = BillStatus.Voided;
                order.Bill.Subtotal = 0;
                order.Bill.ClosedAt = clock.UtcNow;
            }
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        return await GetAsync(id, ct);
    }

    internal static OrderLineDto ToLine(OrderItem i) =>
        new(i.MenuItemId, i.ItemName, i.DietType, i.UnitPrice, i.Quantity, i.LineTotal);

    internal static OrderDto ToDto(Order o) => new(
        o.Id, o.OrderReference, o.Status, o.KitchenStatus, o.PlacedAt, o.ReadyAt, o.ServedAt, o.CancelledAt,
        o.Subtotal, o.TotalQuantity, o.Note,
        o.BillId, o.Bill.BillNumber, o.Bill.Status, o.Bill.RestaurantTableId, o.Bill.TableNumber, o.Bill.Table?.Name,
        o.Items.OrderBy(i => i.Id).Select(ToLine).ToList());

    private async Task<OrderConfirmationDto?> FindConfirmationByRequestIdAsync(Guid requestId, CancellationToken ct)
    {
        var order = await db.Orders.AsNoTracking().Include(o => o.Items).Include(o => o.Bill).ThenInclude(b => b.Table)
            .FirstOrDefaultAsync(o => o.ClientRequestId == requestId, ct);
        if (order is null) return null;

        var ordersOnBill = await db.Orders.CountAsync(o => o.BillId == order.BillId && o.Status == OrderStatus.Placed, ct);
        return new OrderConfirmationDto(order.OrderReference, order.PlacedAt, order.Bill.TableNumber, order.Bill.Table.Name,
            order.Subtotal, order.TotalQuantity, order.Items.Select(ToLine).ToList(), ordersOnBill, order.Bill.Subtotal, order.Note);
    }

    private async Task<string> GenerateReferenceAsync(CancellationToken ct)
    {
        for (var attempt = 0; attempt < 10; attempt++)
        {
            var reference = "OR-" + RandomNumberGenerator.GetString(ReferenceAlphabet, 6);
            if (!await db.Orders.AnyAsync(o => o.OrderReference == reference, ct)) return reference;
        }
        throw new InvalidOperationException("Could not generate a unique order reference.");
    }
}
