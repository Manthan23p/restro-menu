using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>Kitchen screen: orders to cook, and the "ready" tick that lets the cashier print the bill.</summary>
[Route("api/admin/kitchen")]
[Authorize(Roles = StaffRoles.AdminOrKitchen)]
public class KitchenController(IKitchenService kitchen) : StaffControllerBase
{
    /// <summary>Orders to accept or being prepared, oldest first.</summary>
    [HttpGet("orders")]
    public Task<IReadOnlyList<KitchenOrderDto>> Preparing(CancellationToken ct) => kitchen.GetPreparingAsync(ct);

    [HttpPost("orders/{id:int}/accept")]
    public Task<KitchenOrderDto> Accept(int id, CancellationToken ct) => kitchen.AcceptAsync(id, ct);

    [HttpPost("orders/{id:int}/ready")]
    public Task<KitchenOrderDto> Ready(int id, CancellationToken ct) => kitchen.MarkReadyAsync(id, ct);

    /// <summary>Undo an accidental "ready" (only while no waiter has taken it and the bill is still open).</summary>
    [HttpPost("orders/{id:int}/undo-ready")]
    public Task<KitchenOrderDto> UndoReady(int id, CancellationToken ct) => kitchen.UndoReadyAsync(id, ct);
}
