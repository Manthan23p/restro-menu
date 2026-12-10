using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

[Route("api/admin/reports")]
public class ReportsController(IReportService reports) : AdminControllerBase
{
    [HttpGet("daily")]
    public Task<DailySalesReportDto> Daily([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) =>
        reports.GetDailySalesAsync(from, to, ct);

    [HttpGet("monthly")]
    public Task<MonthlySummaryDto> Monthly([FromQuery] int? year, CancellationToken ct) => reports.GetMonthlySummaryAsync(year, ct);

    [HttpGet("top-items")]
    public Task<IReadOnlyList<TopItemDto>> TopItems([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int limit = 10, CancellationToken ct = default) =>
        reports.GetTopItemsAsync(from, to, limit, ct);

    [HttpGet("tables")]
    public Task<TableHistoryReportDto> Tables([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? tableId, CancellationToken ct) =>
        reports.GetTableHistoryAsync(from, to, tableId, ct);
}
