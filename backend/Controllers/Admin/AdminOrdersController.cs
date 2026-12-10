using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>Order list and cancellation: used by the admin and by cashiers.</summary>
[Route("api/admin/orders")]
[Authorize(Roles = StaffRoles.AdminOrCashier)]
public class AdminOrdersController(IOrderService orders) : StaffControllerBase
{
    [HttpGet]
    public Task<PagedResult<OrderDto>> List([FromQuery] OrderQuery query, CancellationToken ct) => orders.ListAsync(query, ct);

    [HttpGet("{id:int}")]
    public Task<OrderDto> Get(int id, CancellationToken ct) => orders.GetAsync(id, ct);

    /// <summary>Cancel an order placed by mistake (only while its bill is open).</summary>
    [HttpPost("{id:int}/cancel")]
    public Task<OrderDto> Cancel(int id, CancellationToken ct) => orders.CancelAsync(id, ct);
}
