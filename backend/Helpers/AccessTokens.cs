using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace RestroMenu.Helpers;

/// <summary>
/// Random access tokens for table QR codes (/t/{token}) and staff sign-in links (/{token}).
/// 32 characters from a 62-letter alphabet (about 190 bits) from the OS's cryptographic RNG, so a token can't be
/// guessed or derived from a table number or a name.
/// </summary>
public static partial class AccessTokens
{
    public const int Length = 32;
    private const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

    public static string New() => RandomNumberGenerator.GetString(Alphabet, Length);

    /// <summary>Cheap shape check before touching the database.</summary>
    public static bool IsWellFormed(string? token) => token is not null && Shape().IsMatch(token);

    /// <summary>
    /// Non-reversible fingerprint stored in a staff session cookie. When the token is regenerated the fingerprint no
    /// longer matches and the session ends.
    /// </summary>
    public static string Fingerprint(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes("restro-staff:" + token)), 0, 12);

    /// <summary>
    /// A staff sign-in token: either generated (32 characters) or chosen by the admin, 8 to 32 letters, digits,
    /// '-' or '_'. Short chosen tokens are easier to guess than generated ones.
    /// </summary>
    public static bool IsValidStaffToken(string? token) => token is not null && StaffShape().IsMatch(token);

    [GeneratedRegex("^[A-Za-z0-9]{32}$")]
    private static partial Regex Shape();

    [GeneratedRegex("^[A-Za-z0-9_-]{8,32}$")]
    private static partial Regex StaffShape();
}
