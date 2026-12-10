using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

[Route("api/admin/menu-items")]
public class MenuItemsController(IMenuItemService items) : AdminControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<MenuItemDto>> List([FromQuery] int? categoryId, [FromQuery] string? search, CancellationToken ct) =>
        items.ListAsync(categoryId, search, ct);

    [HttpGet("{id:int}")]
    public Task<MenuItemDto> Get(int id, CancellationToken ct) => items.GetAsync(id, ct);

    [HttpPost]
    public async Task<ActionResult<MenuItemDto>> Create(MenuItemUpsertRequest request, CancellationToken ct)
    {
        var created = await items.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Update a dish. A new price applies to new orders only.</summary>
    [HttpPut("{id:int}")]
    public Task<MenuItemDto> Update(int id, MenuItemUpsertRequest request, CancellationToken ct) => items.UpdateAsync(id, request, ct);

    [HttpPatch("{id:int}/availability")]
    public Task<MenuItemDto> SetAvailability(int id, ToggleRequest request, CancellationToken ct) => items.SetAvailabilityAsync(id, request.Value, ct);

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await items.DeleteAsync(id, ct);
        return NoContent();
    }
}
