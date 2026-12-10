using System.ComponentModel.DataAnnotations;
using RestroMenu.Models;

namespace RestroMenu.Models.Dtos;

public record ActiveBillSummaryDto(
    int Id, string? BillNumber, BillStatus Status, PaymentStatus PaymentStatus, DateTime OpenedAt,
    DateTime? FinalizedAt, DateTime? LastOrderAt, int OrderCount, int ItemCount, decimal Subtotal, decimal GrandTotal);

/// <summary>Admin view of a table. AccessToken is the secret in its QR code link and is only ever sent to admins.</summary>
public record TableDto(
    int Id, int TableNumber, string? Name, int? Seats, bool IsActive, TableStatus Status, string AccessToken,
    ActiveBillSummaryDto? ActiveBill, DateTime CreatedAt, DateTime UpdatedAt, TableLayoutDto? Layout);

/// <summary>Where a table sits on the floor plan, in quarter-blocks from the top-left corner.</summary>
public record TableLayoutDto(int X, int Y, bool Rotated);

/// <summary>The whole floor plan in one save. Tables that are not listed are taken off the floor.</summary>
public class SaveFloorPlanRequest
{
    [Required, MaxLength(500)]
    public List<FloorPlanItem> Tables { get; set; } = [];
}

public class FloorPlanItem
{
    public int Id { get; set; }

    [Range(0, 400)]
    public int X { get; set; }

    [Range(0, 400)]
    public int Y { get; set; }

    public bool Rotated { get; set; }

    /// <summary>Optional: also set the seat count, which decides how big the table is drawn.</summary>
    [Range(1, 100)]
    public int? Seats { get; set; }
}

public class TableUpsertRequest
{
    [Range(1, 9999, ErrorMessage = "Table number must be between 1 and 9999.")]
    public int TableNumber { get; set; }

    [StringLength(100)]
    public string? Name { get; set; }

    [Range(1, 100)]
    public int? Seats { get; set; }

    public bool IsActive { get; set; } = true;
}

public class BulkCreateTablesRequest
{
    [Range(1, 9999)]
    public int From { get; set; }

    [Range(1, 9999)]
    public int To { get; set; }

    [Range(1, 100)]
    public int? Seats { get; set; }
}
