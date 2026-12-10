using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>Every staff screen reads the settings (name, currency, tax); only the admin changes them.</summary>
[Route("api/admin/settings")]
public class SettingsController(ISettingsService settings) : StaffControllerBase
{
    [HttpGet]
    public Task<SettingsDto> Get(CancellationToken ct) => settings.GetAsync(ct);

    [HttpPut]
    [Authorize(Roles = StaffRoles.Admin)]
    public Task<SettingsDto> Update(SettingsUpdateRequest request, CancellationToken ct) => settings.UpdateAsync(request, ct);

    /// <summary>Switch the customer menu theme (applies immediately to the customer menu).</summary>
    [HttpPut("theme")]
    [Authorize(Roles = StaffRoles.Admin)]
    public Task<SettingsDto> SetTheme(ThemeRequest request, CancellationToken ct) => settings.SetThemeAsync(request.ThemeKey, ct);
}
