using System.ComponentModel.DataAnnotations;
using RestroMenu.Models;

namespace RestroMenu.Models.Dtos;

public enum DiscountType
{
    None = 0,
    Percent = 1,
    Amount = 2
}

/// <summary>A combined line: the same item at the same unit price, summed across all orders on the bill.</summary>
public record BillLineDto(int? MenuItemId, string ItemName, decimal UnitPrice, int Quantity, decimal LineTotal, int OrderCount);

public record BillDto(
    int Id, string? BillNumber, int TableId, int TableNumber, string? TableName,
    BillStatus Status, PaymentStatus PaymentStatus, PaymentMethod? PaymentMethod,
    DateTime OpenedAt, DateTime? FinalizedAt, DateTime? PaidAt, DateTime? ClosedAt,
    decimal Subtotal, decimal? DiscountPercent, decimal DiscountAmount, decimal TaxPercent, string TaxLabel,
    decimal TaxAmount, decimal GrandTotal,
    bool IsEstimate,   // true while open: totals use the current tax rate and no discount
    string Version,    // opaque concurrency version; send back when finalizing to detect orders added meanwhile
    IReadOnlyList<BillLineDto> Lines,
    IReadOnlyList<OrderDto> Orders);

public record ActiveBillDto(
    int Id, string? BillNumber, int TableId, int TableNumber, string? TableName,
    BillStatus Status, PaymentStatus PaymentStatus, DateTime OpenedAt, DateTime? FinalizedAt, DateTime? LastOrderAt,
    int OrderCount, int ItemCount, decimal Subtotal, decimal GrandTotal, bool IsEstimate,
    int PreparingCount); // orders the kitchen hasn't marked ready yet; the bill can't be finalized until this is 0

public record BillHistoryDto(
    int Id, string? BillNumber, int TableId, int TableNumber, string? TableName,
    BillStatus Status, PaymentStatus PaymentStatus, PaymentMethod? PaymentMethod,
    DateTime OpenedAt, DateTime? FinalizedAt, DateTime? ClosedAt,
    int OrderCount, decimal Subtotal, decimal DiscountAmount, decimal TaxAmount, decimal GrandTotal);

public record ReceiptDto(RestaurantInfoDto Restaurant, string? TaxRegistrationNumber, string? ReceiptFooter, BillDto Bill);

public class FinalizeBillRequest
{
    public DiscountType DiscountType { get; set; } = DiscountType.None;

    [Range(typeof(decimal), "0", "99999999")]
    public decimal DiscountValue { get; set; }

    /// <summary>If provided, the bill is also marked as paid with this method.</summary>
    public PaymentMethod? PaymentMethod { get; set; }

    /// <summary>
    /// "Mark as paid": the customer has paid and left, so the bill is finalized, paid and closed in one step and the
    /// table is available straight away. Needs PaymentMethod.
    /// </summary>
    public bool CloseSession { get; set; }

    /// <summary>The bill Version the cashier reviewed; if orders arrived since, finalization is refused.</summary>
    public string? ExpectedVersion { get; set; }
}

public class MarkPaidRequest
{
    [Required]
    public PaymentMethod? PaymentMethod { get; set; }
}

public class CloseBillRequest
{
    /// <summary>Optional: mark an unpaid bill as paid while opening the new session.</summary>
    public PaymentMethod? PaymentMethod { get; set; }
}

public class BillHistoryQuery
{
    public DateOnly? From { get; set; }
    public DateOnly? To { get; set; }
    public int? TableId { get; set; }
    public string? Search { get; set; }
    [Range(1, int.MaxValue)] public int Page { get; set; } = 1;
    [Range(1, 200)] public int PageSize { get; set; } = 25;
}
