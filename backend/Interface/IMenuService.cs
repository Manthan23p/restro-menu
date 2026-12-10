using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Read-only data for the customer menu.</summary>
public interface IMenuService
{
    /// <summary>
    /// Restaurant info and active categories with their items sorted by ascending price.
    /// Refused (menu_not_ready) until the admin has completed setup.
    /// </summary>
    Task<PublicMenuDto> GetMenuAsync(CancellationToken ct = default);
}
