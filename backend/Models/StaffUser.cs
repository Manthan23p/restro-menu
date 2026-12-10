namespace RestroMenu.Models;

/// <summary>A cashier, kitchen or waiter account. Staff sign in by opening their personal link (/{AccessToken}).</summary>
public class StaffUser : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public StaffRole Role { get; set; }

    /// <summary>Random 32-character sign-in token. Regenerating it ends the user's sessions and retires the old link.</summary>
    public string AccessToken { get; set; } = string.Empty;

    /// <summary>Inactive users cannot sign in, and their open sessions stop working.</summary>
    public bool IsActive { get; set; } = true;

    public DateTime? LastLoginAt { get; set; }
}
