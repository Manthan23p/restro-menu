namespace RestroMenu.Models;

/// <summary>
/// A table billing session. All orders from a table are attached to its single active bill
/// until the cashier finalizes it.
/// </summary>
public class Bill : BaseEntity
{
    public int RestaurantTableId { get; set; }
    public RestaurantTable Table { get; set; } = null!;

    /// <summary>Snapshot of the table number when the bill was opened (kept even if the table is renamed or deleted).</summary>
    public int TableNumber { get; set; }

    /// <summary>Sequential invoice number, assigned when the bill is finalized.</summary>
    public string? BillNumber { get; set; }

    public BillStatus Status { get; set; } = BillStatus.Open;

    public DateTime OpenedAt { get; set; }
    public DateTime? FinalizedAt { get; set; }
    public DateTime? ClosedAt { get; set; }

    public PaymentStatus PaymentStatus { get; set; } = PaymentStatus.Unpaid;
    public PaymentMethod? PaymentMethod { get; set; }
    public DateTime? PaidAt { get; set; }

    /// <summary>Running sum of non-cancelled orders while open; frozen at finalization.</summary>
    public decimal Subtotal { get; set; }
    public decimal? DiscountPercent { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal TaxPercent { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal GrandTotal { get; set; }

    /// <summary>SQL Server rowversion; changes whenever the bill row (or a new order touching it) is saved.</summary>
    public byte[] RowVersion { get; set; } = [];

    public ICollection<Order> Orders { get; set; } = new List<Order>();

    /// <summary>Combined, price-snapshotted lines written at finalization.</summary>
    public ICollection<BillItem> Items { get; set; } = new List<BillItem>();
}
