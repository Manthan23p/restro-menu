namespace RestroMenu.Helpers;

/// <summary>Keys of the customer menu themes implemented by the frontend.</summary>
public static class Themes
{
    public const string ModernMinimal = "modern-minimal";
    public const string PremiumDark = "premium-dark";
    public const string ClassicRestaurant = "classic-restaurant";
    public const string RoyalHeritage = "royal-heritage";
    public const string CoastalBreeze = "coastal-breeze";
    public const string RusticCafe = "rustic-cafe";
    public const string PlainPaper = "plain-paper";
    public const string Chalkboard = "chalkboard";
    public const string OceanBlock = "ocean-block";
    public const string SunnyPoster = "sunny-poster";

    /// <summary>A saved key that is no longer listed (a removed theme) falls back to Modern Minimal.</summary>
    public static readonly IReadOnlyList<string> All =
        [ModernMinimal, PremiumDark, ClassicRestaurant, RoyalHeritage, CoastalBreeze, RusticCafe,
         PlainPaper, Chalkboard, OceanBlock, SunnyPoster];

    public static bool IsValid(string? key) => key is not null && All.Contains(key);
}
