namespace RestroMenu.Models;

/// <summary>Common key and audit timestamps (UTC). Timestamps are stamped automatically in AppDbContext.SaveChanges.</summary>
public abstract class BaseEntity
{
    public int Id { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// <summary>Entities that are hidden instead of physically deleted, so historical orders and bills stay intact.</summary>
public interface ISoftDeletable
{
    bool IsDeleted { get; set; }
    DateTime? DeletedAt { get; set; }
}
