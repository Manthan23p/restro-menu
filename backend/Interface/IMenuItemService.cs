using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Dishes on the menu. Price changes apply to new orders only.</summary>
public interface IMenuItemService
{
    Task<IReadOnlyList<MenuItemDto>> ListAsync(int? categoryId, string? search, CancellationToken ct = default);
    Task<MenuItemDto> GetAsync(int id, CancellationToken ct = default);
    Task<MenuItemDto> CreateAsync(MenuItemUpsertRequest req, CancellationToken ct = default);
    Task<MenuItemDto> UpdateAsync(int id, MenuItemUpsertRequest req, CancellationToken ct = default);
    Task<MenuItemDto> SetAvailabilityAsync(int id, bool available, CancellationToken ct = default);

    /// <summary>Soft delete; past orders keep their own copy of the dish.</summary>
    Task DeleteAsync(int id, CancellationToken ct = default);
}
