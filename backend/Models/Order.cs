namespace RestroMenu.Models;

/// <summary>One customer submission. Several orders can belong to the same active table bill.</summary>
public class Order : BaseEntity
{
    public int BillId { get; set; }
    public Bill Bill { get; set; } = null!;

    /// <summary>Short unique reference shown to the customer, e.g. "OR-7K3M9Q".</summary>
    public string OrderReference { get; set; } = string.Empty;

    public OrderStatus Status { get; set; } = OrderStatus.Placed;
    public DateTime PlacedAt { get; set; }
    public DateTime? CancelledAt { get; set; }

    /// <summary>Kitchen progress; only meaningful while Status is Placed.</summary>
    public KitchenStatus KitchenStatus { get; set; } = KitchenStatus.New;
    public DateTime? ReadyAt { get; set; }
    public DateTime? ServedAt { get; set; }

    public decimal Subtotal { get; set; }
    public int TotalQuantity { get; set; }
    public string? Note { get; set; }

    /// <summary>Idempotency key from the client so a double-tap or retry does not create a duplicate order.</summary>
    public Guid? ClientRequestId { get; set; }

    public ICollection<OrderItem> Items { get; set; } = new List<OrderItem>();
}

public class OrderItem
{
    public int Id { get; set; }
    public int OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public int? MenuItemId { get; set; }
    public MenuItem? MenuItem { get; set; }

    /// <summary>Snapshots taken at the moment of ordering.</summary>
    public string ItemName { get; set; } = string.Empty;
    public DietType DietType { get; set; }
    public decimal UnitPrice { get; set; }

    public int Quantity { get; set; }
    public decimal LineTotal { get; set; }
}

/// <summary>A combined bill line (same item at the same price) frozen when the bill is finalized.</summary>
public class BillItem
{
    public int Id { get; set; }
    public int BillId { get; set; }
    public Bill Bill { get; set; } = null!;

    public int? MenuItemId { get; set; }
    public MenuItem? MenuItem { get; set; }

    public string ItemName { get; set; } = string.Empty;
    public decimal UnitPrice { get; set; }
    public int Quantity { get; set; }
    public decimal LineTotal { get; set; }
}
