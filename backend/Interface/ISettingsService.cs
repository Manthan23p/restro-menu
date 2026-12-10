using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Restaurant profile, tax, receipt and theme settings (a single row).</summary>
public interface ISettingsService
{
    Task<RestaurantSettings> GetEntityAsync(CancellationToken ct = default);
    Task<SettingsDto> GetAsync(CancellationToken ct = default);
    Task<RestaurantInfoDto> GetPublicInfoAsync(CancellationToken ct = default);
    Task<SettingsDto> UpdateAsync(SettingsUpdateRequest req, CancellationToken ct = default);
    Task<SettingsDto> SetThemeAsync(string themeKey, CancellationToken ct = default);
}
