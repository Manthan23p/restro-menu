namespace RestroMenu.Models;

public class MenuItem : BaseEntity, ISoftDeletable
{
    public int CategoryId { get; set; }
    public Category Category { get; set; } = null!;

    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }

    /// <summary>Current selling price. Orders copy this value, so changing it never alters history.</summary>
    public decimal Price { get; set; }

    public DietType DietType { get; set; } = DietType.NotApplicable;
    public bool IsAvailable { get; set; } = true;

    public bool IsDeleted { get; set; }
    public DateTime? DeletedAt { get; set; }
}
