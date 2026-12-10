using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>Waiter screen: orders the kitchen marked ready, "take" when a waiter picks one up and "served" once it reaches the table.</summary>
[Route("api/admin/waiter")]
[Authorize(Roles = StaffRoles.AdminOrWaiter)]
public class WaiterController(IKitchenService kitchen) : StaffControllerBase
{
    /// <summary>Orders ready to carry or on their way, longest waiting first.</summary>
    [HttpGet("orders")]
    public Task<IReadOnlyList<KitchenOrderDto>> Ready(CancellationToken ct) => kitchen.GetReadyAsync(ct);

    [HttpPost("orders/{id:int}/take")]
    public Task<KitchenOrderDto> Take(int id, CancellationToken ct) => kitchen.TakeAsync(id, ct);

    [HttpPost("orders/{id:int}/served")]
    public Task<KitchenOrderDto> Served(int id, CancellationToken ct) => kitchen.MarkServedAsync(id, ct);
}
