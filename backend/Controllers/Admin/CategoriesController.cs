using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

[Route("api/admin/categories")]
public class CategoriesController(ICategoryService categories) : AdminControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<CategoryDto>> List(CancellationToken ct) => categories.ListAsync(ct);

    [HttpGet("{id:int}")]
    public Task<CategoryDto> Get(int id, CancellationToken ct) => categories.GetAsync(id, ct);

    [HttpPost]
    public async Task<ActionResult<CategoryDto>> Create(CategoryUpsertRequest request, CancellationToken ct)
    {
        var created = await categories.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public Task<CategoryDto> Update(int id, CategoryUpsertRequest request, CancellationToken ct) => categories.UpdateAsync(id, request, ct);

    [HttpPatch("{id:int}/active")]
    public Task<CategoryDto> SetActive(int id, ToggleRequest request, CancellationToken ct) => categories.SetActiveAsync(id, request.Value, ct);

    /// <summary>Set the display order: send all category ids in the desired order.</summary>
    [HttpPut("reorder")]
    public Task<IReadOnlyList<CategoryDto>> Reorder(ReorderRequest request, CancellationToken ct) => categories.ReorderAsync(request.OrderedIds, ct);

    /// <summary>Soft-deletes the category and its items. Past orders keep their snapshots.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await categories.DeleteAsync(id, ct);
        return NoContent();
    }
}
