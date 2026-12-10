using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Restaurant tables and their live status.</summary>
public interface ITableService
{
    Task<IReadOnlyList<TableDto>> ListAsync(CancellationToken ct = default);
    Task<TableDto> GetAsync(int id, CancellationToken ct = default);
    Task<TableDto> CreateAsync(TableUpsertRequest req, CancellationToken ct = default);

    /// <summary>The table a QR code token belongs to (customer side); not found for unknown, retired or deleted tokens.</summary>
    Task<PublicTableDto> GetPublicAsync(string token, CancellationToken ct = default);

    /// <summary>Creates a range of table numbers, skipping numbers that already exist.</summary>
    Task<IReadOnlyList<TableDto>> BulkCreateAsync(BulkCreateTablesRequest req, CancellationToken ct = default);

    Task<TableDto> UpdateAsync(int id, TableUpsertRequest req, CancellationToken ct = default);
    Task<TableDto> SetActiveAsync(int id, bool active, CancellationToken ct = default);

    /// <summary>Gives the table a new access token. The old QR code stops working immediately.</summary>
    Task<TableDto> RegenerateTokenAsync(int id, CancellationToken ct = default);

    /// <summary>Saves every table's place on the floor plan (and seat counts, when given) in one transaction.</summary>
    Task<IReadOnlyList<TableDto>> SaveFloorPlanAsync(SaveFloorPlanRequest req, CancellationToken ct = default);

    /// <summary>Deletes a table without an active bill.</summary>
    Task DeleteAsync(int id, CancellationToken ct = default);
}
