using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

public sealed class MenuItemService(AppDbContext db) : IMenuItemService
{
    public async Task<IReadOnlyList<MenuItemDto>> ListAsync(int? categoryId, string? search, CancellationToken ct = default)
    {
        var query = db.MenuItems.AsNoTracking().Where(i => !i.IsDeleted && !i.Category.IsDeleted);
        if (categoryId is int cid) query = query.Where(i => i.CategoryId == cid);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(i => i.Name.Contains(term) || (i.Description != null && i.Description.Contains(term)));
        }

        return await query
            .OrderBy(i => i.Category.DisplayOrder).ThenBy(i => i.Price).ThenBy(i => i.Name)
            .Select(i => new MenuItemDto(i.Id, i.CategoryId, i.Category.Name, i.Name, i.Description, i.ImageUrl,
                i.Price, i.DietType, i.IsAvailable, i.CreatedAt, i.UpdatedAt))
            .ToListAsync(ct);
    }

    public async Task<MenuItemDto> GetAsync(int id, CancellationToken ct = default) =>
        await db.MenuItems.AsNoTracking()
            .Where(i => i.Id == id && !i.IsDeleted)
            .Select(i => new MenuItemDto(i.Id, i.CategoryId, i.Category.Name, i.Name, i.Description, i.ImageUrl,
                i.Price, i.DietType, i.IsAvailable, i.CreatedAt, i.UpdatedAt))
            .FirstOrDefaultAsync(ct)
        ?? throw AppException.NotFound("Menu item not found.");

    public async Task<MenuItemDto> CreateAsync(MenuItemUpsertRequest req, CancellationToken ct = default)
    {
        await ValidateAsync(req, ct);
        var item = new MenuItem();
        Apply(item, req);
        db.MenuItems.Add(item);
        await db.SaveChangesAsync(ct);
        return await GetAsync(item.Id, ct);
    }

    /// <summary>Updates the item. Price changes affect only future orders: past orders store their own price snapshot.</summary>
    public async Task<MenuItemDto> UpdateAsync(int id, MenuItemUpsertRequest req, CancellationToken ct = default)
    {
        var item = await FindAsync(id, ct);
        await ValidateAsync(req, ct);
        Apply(item, req);
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<MenuItemDto> SetAvailabilityAsync(int id, bool available, CancellationToken ct = default)
    {
        var item = await FindAsync(id, ct);
        item.IsAvailable = available;
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var item = await FindAsync(id, ct);
        item.IsDeleted = true;
        item.IsAvailable = false;
        await db.SaveChangesAsync(ct);
    }

    private async Task ValidateAsync(MenuItemUpsertRequest req, CancellationToken ct)
    {
        if (!Money.HasAtMostTwoDecimals(req.Price)) throw AppException.BadRequest("Price can have at most 2 decimal places.");
        if (!Enum.IsDefined(req.DietType)) throw AppException.BadRequest("Invalid food type.");
        var categoryExists = await db.Categories.AnyAsync(c => c.Id == req.CategoryId && !c.IsDeleted, ct);
        if (!categoryExists) throw AppException.BadRequest("The selected category does not exist.");
    }

    private static void Apply(MenuItem item, MenuItemUpsertRequest req)
    {
        item.CategoryId = req.CategoryId;
        item.Name = req.Name.Trim();
        item.Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim();
        item.ImageUrl = ImageUrls.Normalize(req.ImageUrl, "Image");
        item.Price = req.Price;
        item.DietType = req.DietType;
        item.IsAvailable = req.IsAvailable;
    }

    private async Task<MenuItem> FindAsync(int id, CancellationToken ct) =>
        await db.MenuItems.FirstOrDefaultAsync(i => i.Id == id && !i.IsDeleted, ct)
        ?? throw AppException.NotFound("Menu item not found.");
}
