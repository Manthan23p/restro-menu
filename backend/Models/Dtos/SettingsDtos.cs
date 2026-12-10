using System.ComponentModel.DataAnnotations;

namespace RestroMenu.Models.Dtos;

public record SettingsDto(
    string Name, string? Tagline, string? LogoUrl, string? Address, string? Phone, string? Email,
    string CurrencySymbol, decimal TaxPercent, string TaxLabel, string? TaxRegistrationNumber,
    string? ReceiptFooter, string ThemeKey, IReadOnlyList<string> AvailableThemes, DateTime UpdatedAt);

public class SettingsUpdateRequest
{
    [Required, StringLength(150, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(200)] public string? Tagline { get; set; }
    [StringLength(500)] public string? LogoUrl { get; set; }
    [StringLength(500)] public string? Address { get; set; }
    [StringLength(50)] public string? Phone { get; set; }
    [StringLength(150)] public string? Email { get; set; }

    [Required, StringLength(5, MinimumLength = 1)]
    public string CurrencySymbol { get; set; } = "₹";

    [Range(typeof(decimal), "0", "100", ErrorMessage = "Tax must be between 0 and 100%.")]
    public decimal TaxPercent { get; set; }

    [Required, StringLength(30, MinimumLength = 1)]
    public string TaxLabel { get; set; } = "GST";

    [StringLength(50)] public string? TaxRegistrationNumber { get; set; }
    [StringLength(300)] public string? ReceiptFooter { get; set; }

    [Required]
    public string ThemeKey { get; set; } = "modern-minimal";
}

public class ThemeRequest
{
    [Required]
    public string ThemeKey { get; set; } = string.Empty;
}

public record UploadResultDto(string Url);

/// <summary>Sign-in with an admin or staff link token.</summary>
public class AdminLoginRequest
{
    [Required, StringLength(128)]
    public string Token { get; set; } = string.Empty;
}

/// <summary>Who is signed in. Role is Admin, Cashier, Kitchen or Waiter.</summary>
public record SessionDto(bool Authenticated, string Role, string Name, string RestaurantName, bool SetupCompleted);

/// <summary>Returned by a successful sign-in so the frontend can send the user to their own screen.</summary>
public record LoginResultDto(string Role);

public record RegeneratedTokenDto(string Token, string AdminUrl);
