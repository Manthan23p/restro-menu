namespace RestroMenu.Models;

/// <summary>Single-row table (Id is always 1) holding the restaurant profile, billing and theme settings.</summary>
public class RestaurantSettings
{
    public const int SingletonId = 1;

    public int Id { get; set; } = SingletonId;
    public string Name { get; set; } = "My Restaurant";
    public string? Tagline { get; set; }
    public string? LogoUrl { get; set; }
    public string? Address { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string CurrencySymbol { get; set; } = "₹";
    public decimal TaxPercent { get; set; }
    public string TaxLabel { get; set; } = "GST";
    public string? TaxRegistrationNumber { get; set; }
    public string? ReceiptFooter { get; set; }
    public string ThemeKey { get; set; } = "modern-minimal";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
