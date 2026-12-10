using Microsoft.EntityFrameworkCore;
using RestroMenu.DataContext;
using RestroMenu.Helpers;
using RestroMenu.Models.Dtos;
using RestroMenu.Interface;

namespace RestroMenu.Services;

/// <summary>Builds the customer-facing menu. Everything is data-driven: categories become pages automatically.</summary>
public sealed class MenuService(AppDbContext db, ISettingsService settings, ISetupService setup) : IMenuService
{
    public async Task<PublicMenuDto> GetMenuAsync(CancellationToken ct = default)
    {
        if (!await setup.IsCompletedAsync(ct))
            throw new AppException(409, "The menu is not open yet. Please check back soon.", "menu_not_ready");

        var restaurant = await settings.GetPublicInfoAsync(ct);

        var categories = await db.Categories.AsNoTracking()
            .Where(c => c.IsActive && !c.IsDeleted)
            .OrderBy(c => c.DisplayOrder).ThenBy(c => c.Name)
            .Select(c => new PublicMenuCategoryDto(
                c.Id, c.Name, c.Description, c.ImageUrl, c.Icon,
                c.Items
                    .Where(i => !i.IsDeleted)
                    // Business rule: items are listed in ascending order of price by default.
                    .OrderBy(i => i.Price).ThenBy(i => i.Name)
                    .Select(i => new PublicMenuItemDto(i.Id, i.Name, i.Description, i.ImageUrl, i.Price, i.DietType, i.IsAvailable))
                    .ToList()))
            .ToListAsync(ct);

        // A category without any items would be an empty page, so it is hidden until items are added.
        return new PublicMenuDto(restaurant, categories.Where(c => c.Items.Count > 0).ToList());
    }
}
