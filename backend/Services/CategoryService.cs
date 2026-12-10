using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

public sealed class CategoryService(AppDbContext db) : ICategoryService
{
    public async Task<IReadOnlyList<CategoryDto>> ListAsync(CancellationToken ct = default) =>
        await db.Categories.AsNoTracking()
            .Where(c => !c.IsDeleted)
            .OrderBy(c => c.DisplayOrder).ThenBy(c => c.Name)
            .Select(c => new CategoryDto(
                c.Id, c.Name, c.Description, c.ImageUrl, c.Icon, c.DisplayOrder, c.IsActive,
                c.Items.Count(i => !i.IsDeleted),
                c.Items.Count(i => !i.IsDeleted && i.IsAvailable),
                c.CreatedAt, c.UpdatedAt))
            .ToListAsync(ct);

    public async Task<CategoryDto> GetAsync(int id, CancellationToken ct = default) =>
        (await ListAsync(ct)).FirstOrDefault(c => c.Id == id) ?? throw AppException.NotFound("Category not found.");

    public async Task<CategoryDto> CreateAsync(CategoryUpsertRequest req, CancellationToken ct = default)
    {
        var name = req.Name.Trim();
        await EnsureUniqueNameAsync(name, null, ct);

        var displayOrder = req.DisplayOrder
            ?? (await db.Categories.Where(c => !c.IsDeleted).MaxAsync(c => (int?)c.DisplayOrder, ct) ?? 0) + 1;

        var category = new Category
        {
            Name = name,
            Description = Clean(req.Description),
            ImageUrl = ImageUrls.Normalize(req.ImageUrl, "Image"),
            Icon = Clean(req.Icon),
            DisplayOrder = displayOrder,
            IsActive = req.IsActive
        };
        db.Categories.Add(category);
        await db.SaveChangesAsync(ct);
        return await GetAsync(category.Id, ct);
    }

    public async Task<CategoryDto> UpdateAsync(int id, CategoryUpsertRequest req, CancellationToken ct = default)
    {
        var category = await FindAsync(id, ct);
        var name = req.Name.Trim();
        await EnsureUniqueNameAsync(name, id, ct);

        category.Name = name;
        category.Description = Clean(req.Description);
        category.ImageUrl = ImageUrls.Normalize(req.ImageUrl, "Image");
        category.Icon = Clean(req.Icon);
        if (req.DisplayOrder is int order) category.DisplayOrder = order;
        category.IsActive = req.IsActive;
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<CategoryDto> SetActiveAsync(int id, bool active, CancellationToken ct = default)
    {
        var category = await FindAsync(id, ct);
        category.IsActive = active;
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    /// <summary>Soft-deletes the category and its items (order history keeps its own snapshots).</summary>
    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var category = await db.Categories.Include(c => c.Items.Where(i => !i.IsDeleted))
            .FirstOrDefaultAsync(c => c.Id == id && !c.IsDeleted, ct) ?? throw AppException.NotFound("Category not found.");

        category.IsDeleted = true;
        category.IsActive = false;
        foreach (var item in category.Items)
        {
            item.IsDeleted = true;
            item.IsAvailable = false;
        }
        await db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<CategoryDto>> ReorderAsync(IReadOnlyList<int> orderedIds, CancellationToken ct = default)
    {
        if (orderedIds.Distinct().Count() != orderedIds.Count) throw AppException.BadRequest("Duplicate category ids.");

        var categories = await db.Categories.Where(c => !c.IsDeleted).ToListAsync(ct);
        var byId = categories.ToDictionary(c => c.Id);
        if (orderedIds.Any(id => !byId.ContainsKey(id))) throw AppException.BadRequest("Unknown category id in the new order.");

        var position = 1;
        foreach (var id in orderedIds) byId[id].DisplayOrder = position++;
        // Categories not mentioned keep their relative order after the listed ones.
        foreach (var c in categories.Where(c => !orderedIds.Contains(c.Id)).OrderBy(c => c.DisplayOrder))
            c.DisplayOrder = position++;

        await db.SaveChangesAsync(ct);
        return await ListAsync(ct);
    }

    private async Task<Category> FindAsync(int id, CancellationToken ct) =>
        await db.Categories.FirstOrDefaultAsync(c => c.Id == id && !c.IsDeleted, ct)
        ?? throw AppException.NotFound("Category not found.");

    private async Task EnsureUniqueNameAsync(string name, int? exceptId, CancellationToken ct)
    {
        var exists = await db.Categories.AnyAsync(c => !c.IsDeleted && c.Name == name && c.Id != exceptId, ct);
        if (exists) throw AppException.Conflict($"A category named \"{name}\" already exists.", "duplicate_name");
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
