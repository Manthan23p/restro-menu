using System.ComponentModel.DataAnnotations;
using RestroMenu.Models;

namespace RestroMenu.Models.Dtos;

// ---------- Public (customer) ----------

public record RestaurantInfoDto(
    string Name, string? Tagline, string? LogoUrl, string? Address, string? Phone, string? Email,
    string CurrencySymbol, decimal TaxPercent, string TaxLabel, string ThemeKey);

public record PublicMenuItemDto(
    int Id, string Name, string? Description, string? ImageUrl, decimal Price, DietType DietType, bool IsAvailable);

public record PublicMenuCategoryDto(
    int Id, string Name, string? Description, string? ImageUrl, string? Icon, IReadOnlyList<PublicMenuItemDto> Items);

public record PublicMenuDto(RestaurantInfoDto Restaurant, IReadOnlyList<PublicMenuCategoryDto> Categories);

/// <summary>The table a QR code belongs to, as shown to the customer.</summary>
public record PublicTableDto(int TableNumber, string? Name, bool IsActive);

// ---------- Categories (admin) ----------

public record CategoryDto(
    int Id, string Name, string? Description, string? ImageUrl, string? Icon, int DisplayOrder, bool IsActive,
    int ItemCount, int AvailableItemCount, DateTime CreatedAt, DateTime UpdatedAt);

public class CategoryUpsertRequest
{
    [Required, StringLength(100, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(500)]
    public string? Description { get; set; }

    [StringLength(500)]
    public string? ImageUrl { get; set; }

    [StringLength(16)]
    public string? Icon { get; set; }

    [Range(0, 10000)]
    public int? DisplayOrder { get; set; }

    public bool IsActive { get; set; } = true;
}

public class ReorderRequest
{
    [Required, MinLength(1)]
    public List<int> OrderedIds { get; set; } = [];
}

public class ToggleRequest
{
    public bool Value { get; set; }
}

// ---------- Menu items (admin) ----------

public record MenuItemDto(
    int Id, int CategoryId, string CategoryName, string Name, string? Description, string? ImageUrl,
    decimal Price, DietType DietType, bool IsAvailable, DateTime CreatedAt, DateTime UpdatedAt);

public class MenuItemUpsertRequest
{
    [Range(1, int.MaxValue, ErrorMessage = "Please choose a category.")]
    public int CategoryId { get; set; }

    [Required, StringLength(150, MinimumLength = 1)]
    public string Name { get; set; } = string.Empty;

    [StringLength(1000)]
    public string? Description { get; set; }

    [StringLength(500)]
    public string? ImageUrl { get; set; }

    [Range(typeof(decimal), "0", "99999999", ErrorMessage = "Price must be between 0 and 99,999,999.")]
    public decimal Price { get; set; }

    [EnumDataType(typeof(DietType))]
    public DietType DietType { get; set; } = DietType.NotApplicable;

    public bool IsAvailable { get; set; } = true;
}
