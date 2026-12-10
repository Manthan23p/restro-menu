using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

[Route("api/admin/tables")]
public class AdminTablesController(ITableService tables) : AdminControllerBase
{
    /// <summary>All tables with their live status and active bill summary.</summary>
    [HttpGet]
    public Task<IReadOnlyList<TableDto>> List(CancellationToken ct) => tables.ListAsync(ct);

    [HttpGet("{id:int}")]
    public Task<TableDto> Get(int id, CancellationToken ct) => tables.GetAsync(id, ct);

    [HttpPost]
    public async Task<ActionResult<TableDto>> Create(TableUpsertRequest request, CancellationToken ct)
    {
        var created = await tables.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Create a range of tables (e.g. 1–20); numbers that already exist are skipped.</summary>
    [HttpPost("bulk")]
    public Task<IReadOnlyList<TableDto>> BulkCreate(BulkCreateTablesRequest request, CancellationToken ct) => tables.BulkCreateAsync(request, ct);

    /// <summary>Saves the floor plan: each listed table's position; tables left out are taken off the floor.</summary>
    [HttpPut("layout")]
    public Task<IReadOnlyList<TableDto>> SaveFloorPlan(SaveFloorPlanRequest request, CancellationToken ct) => tables.SaveFloorPlanAsync(request, ct);

    [HttpPut("{id:int}")]
    public Task<TableDto> Update(int id, TableUpsertRequest request, CancellationToken ct) => tables.UpdateAsync(id, request, ct);

    [HttpPatch("{id:int}/active")]
    public Task<TableDto> SetActive(int id, ToggleRequest request, CancellationToken ct) => tables.SetActiveAsync(id, request.Value, ct);

    /// <summary>Gives the table a new QR code. The old printed code stops working immediately.</summary>
    [HttpPost("{id:int}/regenerate-token")]
    public Task<TableDto> RegenerateToken(int id, CancellationToken ct) => tables.RegenerateTokenAsync(id, ct);

    /// <summary>Deletes a table that has no active bill (historic bills are kept).</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await tables.DeleteAsync(id, ct);
        return NoContent();
    }
}
