using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

[Route("api/admin/dashboard")]
public class DashboardController(IReportService reports) : AdminControllerBase
{
    /// <summary>Today's sales and orders, active tables, unpaid bills, menu counts, last 7 days, top items, recent orders.</summary>
    [HttpGet]
    public Task<DashboardDto> Get(CancellationToken ct) => reports.GetDashboardAsync(ct);
}
