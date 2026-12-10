using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Menu categories (one menu page each).</summary>
public interface ICategoryService
{
    Task<IReadOnlyList<CategoryDto>> ListAsync(CancellationToken ct = default);
    Task<CategoryDto> GetAsync(int id, CancellationToken ct = default);
    Task<CategoryDto> CreateAsync(CategoryUpsertRequest req, CancellationToken ct = default);
    Task<CategoryDto> UpdateAsync(int id, CategoryUpsertRequest req, CancellationToken ct = default);
    Task<CategoryDto> SetActiveAsync(int id, bool active, CancellationToken ct = default);

    /// <summary>Soft-deletes the category and its items.</summary>
    Task DeleteAsync(int id, CancellationToken ct = default);

    /// <summary>Sets the page order from the given list of category ids.</summary>
    Task<IReadOnlyList<CategoryDto>> ReorderAsync(IReadOnlyList<int> orderedIds, CancellationToken ct = default);
}
