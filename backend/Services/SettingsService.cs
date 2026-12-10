using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

public sealed class SettingsService(AppDbContext db) : ISettingsService
{
    public async Task<RestaurantSettings> GetEntityAsync(CancellationToken ct = default)
    {
        var settings = await db.RestaurantSettings.FirstOrDefaultAsync(s => s.Id == RestaurantSettings.SingletonId, ct);
        if (settings is not null) return settings;

        settings = new RestaurantSettings();
        db.RestaurantSettings.Add(settings);
        await db.SaveChangesAsync(ct);
        return settings;
    }

    public async Task<SettingsDto> GetAsync(CancellationToken ct = default) => ToDto(await GetEntityAsync(ct));

    public async Task<RestaurantInfoDto> GetPublicInfoAsync(CancellationToken ct = default) => ToPublic(await GetEntityAsync(ct));

    public async Task<SettingsDto> UpdateAsync(SettingsUpdateRequest req, CancellationToken ct = default)
    {
        if (!Themes.IsValid(req.ThemeKey)) throw AppException.BadRequest("Unknown theme.");
        if (!Money.HasAtMostTwoDecimals(req.TaxPercent)) throw AppException.BadRequest("Tax percentage can have at most 2 decimals.");

        var s = await GetEntityAsync(ct);
        s.Name = req.Name.Trim();
        s.Tagline = Clean(req.Tagline);
        s.LogoUrl = ImageUrls.Normalize(req.LogoUrl, "Logo");
        s.Address = Clean(req.Address);
        s.Phone = Clean(req.Phone);
        s.Email = Clean(req.Email);
        s.CurrencySymbol = req.CurrencySymbol.Trim();
        s.TaxPercent = req.TaxPercent;
        s.TaxLabel = req.TaxLabel.Trim();
        s.TaxRegistrationNumber = Clean(req.TaxRegistrationNumber);
        s.ReceiptFooter = Clean(req.ReceiptFooter);
        s.ThemeKey = req.ThemeKey;
        await db.SaveChangesAsync(ct);
        return ToDto(s);
    }

    public async Task<SettingsDto> SetThemeAsync(string themeKey, CancellationToken ct = default)
    {
        if (!Themes.IsValid(themeKey)) throw AppException.BadRequest("Unknown theme.");
        var s = await GetEntityAsync(ct);
        s.ThemeKey = themeKey;
        await db.SaveChangesAsync(ct);
        return ToDto(s);
    }

    public static RestaurantInfoDto ToPublic(RestaurantSettings s) => new(
        s.Name, s.Tagline, s.LogoUrl, s.Address, s.Phone, s.Email, s.CurrencySymbol, s.TaxPercent, s.TaxLabel,
        Themes.IsValid(s.ThemeKey) ? s.ThemeKey : Themes.ModernMinimal);

    private static SettingsDto ToDto(RestaurantSettings s) => new(
        s.Name, s.Tagline, s.LogoUrl, s.Address, s.Phone, s.Email, s.CurrencySymbol, s.TaxPercent, s.TaxLabel,
        s.TaxRegistrationNumber, s.ReceiptFooter, Themes.IsValid(s.ThemeKey) ? s.ThemeKey : Themes.ModernMinimal, Themes.All, s.UpdatedAt);

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
