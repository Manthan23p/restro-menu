using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Dashboard figures and lightweight sales reports. Sales count on the day a bill is finalized.</summary>
public interface IReportService
{
    Task<DashboardDto> GetDashboardAsync(CancellationToken ct = default);
    Task<DailySalesReportDto> GetDailySalesAsync(DateOnly? from, DateOnly? to, CancellationToken ct = default);
    Task<MonthlySummaryDto> GetMonthlySummaryAsync(int? year, CancellationToken ct = default);
    Task<IReadOnlyList<TopItemDto>> GetTopItemsAsync(DateOnly? from, DateOnly? to, int limit, CancellationToken ct = default);
    Task<TableHistoryReportDto> GetTableHistoryAsync(DateOnly? from, DateOnly? to, int? tableId, CancellationToken ct = default);
}
