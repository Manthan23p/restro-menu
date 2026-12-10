using System.ComponentModel.DataAnnotations;

namespace RestroMenu.Models.Dtos;

/// <summary>Setup is complete once the restaurant has at least one table (and so at least one QR code).</summary>
public record SetupStatusDto(bool Completed, int TableCount);

/// <summary>First-run setup: the restaurant basics and how many tables to create (numbered 1..TableCount).</summary>
public class SetupRequest
{
    [Required, StringLength(150, MinimumLength = 1)]
    public string RestaurantName { get; set; } = string.Empty;

    [Range(1, 200, ErrorMessage = "Number of tables must be between 1 and 200.")]
    public int TableCount { get; set; }

    [Required, StringLength(5, MinimumLength = 1)]
    public string CurrencySymbol { get; set; } = "₹";

    [Range(typeof(decimal), "0", "100", ErrorMessage = "Tax must be between 0 and 100%.")]
    public decimal TaxPercent { get; set; }
}
