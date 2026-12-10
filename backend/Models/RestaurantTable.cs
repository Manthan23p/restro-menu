namespace RestroMenu.Models;

public class RestaurantTable : BaseEntity, ISoftDeletable
{
    /// <summary>The number printed on the physical table. Unique among non-deleted tables.</summary>
    public int TableNumber { get; set; }

    /// <summary>Optional friendly label, e.g. "Window" or "Patio 2".</summary>
    public string? Name { get; set; }

    /// <summary>
    /// Random 32-character key in this table's QR code link (/t/{token}). It is the only way customers reach the menu
    /// for this table. Regenerating it retires the old QR code.
    /// </summary>
    public string AccessToken { get; set; } = string.Empty;

    public int? Seats { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>
    /// Position on the admin's floor plan, in quarter-blocks from the top-left corner (a 4-seat table is one block,
    /// i.e. 4 units, wide). Null while the table has not been placed on the floor.
    /// </summary>
    public int? LayoutX { get; set; }
    public int? LayoutY { get; set; }

    /// <summary>Turned a quarter turn on the floor plan (its long side runs top to bottom).</summary>
    public bool LayoutRotated { get; set; }

    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }

    public ICollection<Bill> Bills { get; set; } = new List<Bill>();
}
