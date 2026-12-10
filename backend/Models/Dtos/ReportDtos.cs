namespace RestroMenu.Models.Dtos;

public record DayPointDto(DateOnly Date, decimal Sales, int Bills, int Orders);

public record TopItemDto(int? MenuItemId, string ItemName, int Quantity, decimal Revenue);

public record RecentOrderDto(int Id, string OrderReference, int TableNumber, DateTime PlacedAt, decimal Subtotal, int TotalQuantity, string Status);

public record DashboardDto(
    decimal TodaySales, int TodayBills, int TodayOrders, decimal TodayOrderValue,
    int ActiveTables, decimal OpenBillsAmount, int PendingBills, decimal PendingAmount,
    int TotalMenuItems, int AvailableMenuItems, int TotalCategories, int TotalTables,
    IReadOnlyList<DayPointDto> Last7Days, IReadOnlyList<TopItemDto> TopItems, IReadOnlyList<RecentOrderDto> RecentOrders,
    string CurrencySymbol);

public record DailySalesRowDto(DateOnly Date, int Bills, int Orders, decimal Subtotal, decimal Discount, decimal Tax, decimal Total);

public record DailySalesReportDto(DateOnly From, DateOnly To, IReadOnlyList<DailySalesRowDto> Days,
    int TotalBills, int TotalOrders, decimal TotalSales, decimal AverageBill);

public record MonthlyRowDto(int Month, string Name, int Bills, int Orders, decimal Subtotal, decimal Discount, decimal Tax, decimal Total);

public record MonthlySummaryDto(int Year, IReadOnlyList<MonthlyRowDto> Months, int TotalBills, int TotalOrders, decimal TotalSales);

public record TableSummaryRowDto(int TableId, int TableNumber, string? TableName, int Bills, decimal Total, DateTime? LastBillAt);

public record TableHistoryReportDto(DateOnly From, DateOnly To, IReadOnlyList<TableSummaryRowDto> Tables, IReadOnlyList<BillHistoryDto> Bills);
