namespace RestroMenu.Helpers;

/// <summary>Back-office sign-in: the admin link and every staff link are exchanged for the same kind of session cookie.</summary>
public static class AdminAuth
{
    public const string Scheme = "AdminCookie";
    public const string CookieName = "rm_admin";
    /// <summary>Claim holding a fingerprint of the token used to sign in; sessions die when that token is regenerated.</summary>
    public const string FingerprintClaim = "tfp";
    /// <summary>Claim holding the StaffUser id (absent for the admin).</summary>
    public const string StaffIdClaim = "sid";
    public const string EnvironmentVariable = "Admin__Token";
}

/// <summary>Role names used in the session cookie and in [Authorize(Roles = ...)].</summary>
public static class StaffRoles
{
    public const string Admin = "Admin";
    public const string Cashier = "Cashier";
    public const string Kitchen = "Kitchen";
    public const string Waiter = "Waiter";

    public const string AdminOrCashier = Admin + "," + Cashier;
    public const string AdminOrKitchen = Admin + "," + Kitchen;
    public const string AdminOrWaiter = Admin + "," + Waiter;
    public const string Everyone = Admin + "," + Cashier + "," + Kitchen + "," + Waiter;
}
