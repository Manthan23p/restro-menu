using System.Globalization;
using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

/// <summary>
/// Lightweight analytics. "Sales" = grand total of finalized bills, attributed to the local day they were finalized.
/// Rows are aggregated in memory after a date-bounded query, which is ample for a single restaurant.
/// </summary>
public sealed class ReportService(AppDbContext db, RestaurantClock clock, ISettingsService settingsService, IBillingService billing) : IReportService
{
    private const int MaxRangeDays = 400;

    public async Task<DashboardDto> GetDashboardAsync(CancellationToken ct = default)
    {
        var settings = await settingsService.GetEntityAsync(ct);
        var today = clock.Today;
        var (todayStart, todayEnd) = clock.RangeUtc(today, today);
        var (weekStart, _) = clock.RangeUtc(today.AddDays(-6), today);

        var bills = await FinalizedBillRowsAsync(weekStart, todayEnd, ct);
        var orders = await db.Orders.AsNoTracking()
            .Where(o => o.Status == OrderStatus.Placed && o.PlacedAt >= weekStart && o.PlacedAt < todayEnd)
            .Select(o => new { o.PlacedAt, o.Subtotal })
            .ToListAsync(ct);

        var todayBills = bills.Where(b => b.FinalizedAt >= todayStart).ToList();
        var todayOrders = orders.Where(o => o.PlacedAt >= todayStart).ToList();

        var active = await db.Bills.AsNoTracking()
            .Where(b => b.Status == BillStatus.Open || b.Status == BillStatus.Finalized)
            .Select(b => new { b.Status, b.PaymentStatus, b.Subtotal, b.GrandTotal })
            .ToListAsync(ct);

        var last7 = Enumerable.Range(0, 7).Select(i => today.AddDays(-6 + i)).Select(day => new DayPointDto(
            day,
            bills.Where(b => clock.LocalDate(b.FinalizedAt) == day).Sum(b => b.GrandTotal),
            bills.Count(b => clock.LocalDate(b.FinalizedAt) == day),
            orders.Count(o => clock.LocalDate(o.PlacedAt) == day))).ToList();

        var topItems = await TopItemsQueryAsync(today.AddDays(-29), today, 5, ct);

        var recent = await db.Orders.AsNoTracking()
            .OrderByDescending(o => o.PlacedAt).Take(8)
            .Select(o => new RecentOrderDto(o.Id, o.OrderReference, o.Bill.TableNumber, o.PlacedAt, o.Subtotal, o.TotalQuantity, o.Status.ToString()))
            .ToListAsync(ct);

        return new DashboardDto(
            TodaySales: todayBills.Sum(b => b.GrandTotal),
            TodayBills: todayBills.Count,
            TodayOrders: todayOrders.Count,
            TodayOrderValue: todayOrders.Sum(o => o.Subtotal),
            ActiveTables: active.Count(b => b.Status == BillStatus.Open),
            OpenBillsAmount: active.Where(b => b.Status == BillStatus.Open).Sum(b => BillingService.EstimateGrandTotal(b.Subtotal, settings.TaxPercent)),
            PendingBills: active.Count(b => b.Status == BillStatus.Finalized && b.PaymentStatus == PaymentStatus.Unpaid),
            PendingAmount: active.Where(b => b.Status == BillStatus.Finalized && b.PaymentStatus == PaymentStatus.Unpaid).Sum(b => b.GrandTotal),
            TotalMenuItems: await db.MenuItems.CountAsync(i => !i.IsDeleted && !i.Category.IsDeleted, ct),
            AvailableMenuItems: await db.MenuItems.CountAsync(i => !i.IsDeleted && !i.Category.IsDeleted && i.IsAvailable, ct),
            TotalCategories: await db.Categories.CountAsync(c => !c.IsDeleted, ct),
            TotalTables: await db.RestaurantTables.CountAsync(t => !t.IsDeleted, ct),
            Last7Days: last7,
            TopItems: topItems,
            RecentOrders: recent,
            CurrencySymbol: settings.CurrencySymbol);
    }

    public async Task<DailySalesReportDto> GetDailySalesAsync(DateOnly? from, DateOnly? to, CancellationToken ct = default)
    {
        var (f, t) = NormalizeRange(from, to, 29);
        var (startUtc, endUtc) = clock.RangeUtc(f, t);

        var bills = await FinalizedBillRowsAsync(startUtc, endUtc, ct);
        var orders = await db.Orders.AsNoTracking()
            .Where(o => o.Status == OrderStatus.Placed && o.PlacedAt >= startUtc && o.PlacedAt < endUtc)
            .Select(o => o.PlacedAt).ToListAsync(ct);

        var billsByDay = bills.ToLookup(b => clock.LocalDate(b.FinalizedAt));
        var ordersByDay = orders.ToLookup(clock.LocalDate);

        var days = new List<DailySalesRowDto>();
        for (var d = f; d <= t; d = d.AddDays(1))
        {
            var dayBills = billsByDay[d].ToList();
            days.Add(new DailySalesRowDto(d, dayBills.Count, ordersByDay[d].Count(),
                dayBills.Sum(b => b.Subtotal), dayBills.Sum(b => b.DiscountAmount), dayBills.Sum(b => b.TaxAmount), dayBills.Sum(b => b.GrandTotal)));
        }

        var totalSales = bills.Sum(b => b.GrandTotal);
        return new DailySalesReportDto(f, t, days, bills.Count, orders.Count, totalSales,
            bills.Count == 0 ? 0 : Money.Round(totalSales / bills.Count));
    }

    public async Task<MonthlySummaryDto> GetMonthlySummaryAsync(int? year, CancellationToken ct = default)
    {
        var y = year ?? clock.Today.Year;
        if (y is < 2000 or > 2100) throw AppException.BadRequest("Invalid year.");
        var (startUtc, endUtc) = clock.RangeUtc(new DateOnly(y, 1, 1), new DateOnly(y, 12, 31));

        var bills = await FinalizedBillRowsAsync(startUtc, endUtc, ct);
        var orders = await db.Orders.AsNoTracking()
            .Where(o => o.Status == OrderStatus.Placed && o.PlacedAt >= startUtc && o.PlacedAt < endUtc)
            .Select(o => o.PlacedAt).ToListAsync(ct);

        var billsByMonth = bills.ToLookup(b => clock.LocalDate(b.FinalizedAt).Month);
        var ordersByMonth = orders.ToLookup(o => clock.LocalDate(o).Month);

        var months = Enumerable.Range(1, 12).Select(m =>
        {
            var mb = billsByMonth[m].ToList();
            return new MonthlyRowDto(m, CultureInfo.InvariantCulture.DateTimeFormat.GetAbbreviatedMonthName(m),
                mb.Count, ordersByMonth[m].Count(), mb.Sum(b => b.Subtotal), mb.Sum(b => b.DiscountAmount),
                mb.Sum(b => b.TaxAmount), mb.Sum(b => b.GrandTotal));
        }).ToList();

        return new MonthlySummaryDto(y, months, bills.Count, orders.Count, bills.Sum(b => b.GrandTotal));
    }

    public async Task<IReadOnlyList<TopItemDto>> GetTopItemsAsync(DateOnly? from, DateOnly? to, int limit, CancellationToken ct = default)
    {
        var (f, t) = NormalizeRange(from, to, 29);
        return await TopItemsQueryAsync(f, t, Math.Clamp(limit, 1, 50), ct);
    }

    public async Task<TableHistoryReportDto> GetTableHistoryAsync(DateOnly? from, DateOnly? to, int? tableId, CancellationToken ct = default)
    {
        var (f, t) = NormalizeRange(from, to, 29);
        var query = billing.FinalizedBillsQuery(f, t, tableId);

        var summaryRows = await query
            .GroupBy(b => new { b.RestaurantTableId, b.TableNumber, b.Table.Name })
            .Select(g => new { g.Key.RestaurantTableId, g.Key.TableNumber, g.Key.Name, Bills = g.Count(),
                Total = g.Sum(b => b.GrandTotal), Last = g.Max(b => b.FinalizedAt) })
            .ToListAsync(ct);
        var summary = summaryRows
            .Select(r => new TableSummaryRowDto(r.RestaurantTableId, r.TableNumber, r.Name, r.Bills, r.Total, r.Last))
            .ToList();

        var bills = await query.OrderByDescending(b => b.FinalizedAt).Take(500)
            .Select(BillingService.HistoryProjection()).ToListAsync(ct);

        return new TableHistoryReportDto(f, t, summary.OrderBy(s => s.TableNumber).ToList(), bills);
    }

    private async Task<IReadOnlyList<TopItemDto>> TopItemsQueryAsync(DateOnly from, DateOnly to, int limit, CancellationToken ct)
    {
        var (startUtc, endUtc) = clock.RangeUtc(from, to);
        var rows = await db.OrderItems.AsNoTracking()
            .Where(i => i.Order.Status == OrderStatus.Placed && i.Order.PlacedAt >= startUtc && i.Order.PlacedAt < endUtc)
            .GroupBy(i => new { i.MenuItemId, i.ItemName })
            .Select(g => new { g.Key.MenuItemId, g.Key.ItemName, Quantity = g.Sum(i => i.Quantity), Revenue = g.Sum(i => i.LineTotal) })
            .OrderByDescending(x => x.Quantity).ThenByDescending(x => x.Revenue)
            .Take(limit)
            .ToListAsync(ct);
        return rows.Select(r => new TopItemDto(r.MenuItemId, r.ItemName, r.Quantity, r.Revenue)).ToList();
    }

    private sealed record BillRow(DateTime FinalizedAt, decimal Subtotal, decimal DiscountAmount, decimal TaxAmount, decimal GrandTotal);

    private async Task<List<BillRow>> FinalizedBillRowsAsync(DateTime startUtc, DateTime endUtc, CancellationToken ct) =>
        await db.Bills.AsNoTracking()
            .Where(b => (b.Status == BillStatus.Finalized || b.Status == BillStatus.Closed)
                        && b.FinalizedAt >= startUtc && b.FinalizedAt < endUtc)
            .Select(b => new BillRow(b.FinalizedAt!.Value, b.Subtotal, b.DiscountAmount, b.TaxAmount, b.GrandTotal))
            .ToListAsync(ct);

    private (DateOnly From, DateOnly To) NormalizeRange(DateOnly? from, DateOnly? to, int defaultDays)
    {
        var t = to ?? clock.Today;
        var f = from ?? t.AddDays(-defaultDays);
        if (f > t) throw AppException.BadRequest("'from' must be on or before 'to'.");
        if (t.DayNumber - f.DayNumber > MaxRangeDays) throw AppException.BadRequest($"Date range cannot exceed {MaxRangeDays} days.");
        return (f, t);
    }
}
