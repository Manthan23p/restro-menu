using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Primitives;
using RestroMenu.Helpers;
using RestroMenu.Interface;

namespace RestroMenu.Services;

/// <summary>
/// Owns the admin access token: validation (constant time), first-run generation, and regeneration.
/// The token lives in appsettings.json (Admin:Token) and is never returned by any public endpoint.
/// </summary>
public sealed partial class AdminTokenService : IAdminTokenService
{
    public const int GeneratedLength = 32;
    private const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

    private readonly string _settingsPath;
    private readonly ILogger<AdminTokenService> _logger;
    private readonly IConfiguration _configuration;
    private readonly Lock _sync = new();
    private volatile string _token;

    public AdminTokenService(IConfiguration configuration, IWebHostEnvironment env, ILogger<AdminTokenService> logger)
    {
        _configuration = configuration;
        _logger = logger;
        _settingsPath = Path.Combine(env.ContentRootPath, "appsettings.json");
        _token = configuration["Admin:Token"] ?? string.Empty;

        // Pick up manual edits of appsettings.json without a restart.
        ChangeToken.OnChange(configuration.GetReloadToken, () =>
        {
            var configured = _configuration["Admin:Token"];
            if (IsWellFormed(configured) && configured != _token)
            {
                _token = configured!;
                _logger.LogInformation("Admin token changed in configuration; existing admin sessions are now invalid.");
            }
        });
    }

    public string FrontendUrl => (_configuration["App:FrontendUrl"] ?? "http://localhost:3000").TrimEnd('/');

    /// <summary>A short, non-reversible fingerprint of the current token (stored inside the encrypted auth cookie).</summary>
    public string CurrentFingerprint => Fingerprint(_token);

    /// <summary>
    /// A configured token may be any 8–128 letters, digits, '-' or '_' (e.g. a fixed word chosen by the owner).
    /// A generated token is always 32 random characters.
    /// </summary>
    [GeneratedRegex("^[A-Za-z0-9_-]{8,128}$")]
    private static partial Regex TokenPattern();

    public static bool IsWellFormed(string? token) => token is not null && TokenPattern().IsMatch(token);

    public static string Generate() => RandomNumberGenerator.GetString(Alphabet, GeneratedLength);

    /// <summary>Constant-time comparison against the configured token.</summary>
    public bool Validate(string? candidate)
    {
        if (string.IsNullOrEmpty(candidate) || !IsWellFormed(_token)) return false;
        var a = SHA256.HashData(Encoding.UTF8.GetBytes(candidate));
        var b = SHA256.HashData(Encoding.UTF8.GetBytes(_token));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }

    /// <summary>Generates and persists a token on first run (or when the configured one is missing/malformed).</summary>
    public void EnsureConfigured()
    {
        if (IsWellFormed(_token)) return;

        lock (_sync)
        {
            if (IsWellFormed(_token)) return;
            var token = Generate();
            AdminSettingsFile.WriteToken(_settingsPath, token);
            _token = token;
            _logger.LogWarning(
                "No valid admin token was configured. A new 32-character token was generated and saved to {Path} (Admin:Token). Admin URL: {Url}",
                _settingsPath, $"{FrontendUrl}/{token}");
        }
    }

    /// <summary>Creates a new token, saves it to appsettings.json, and returns it. Old sessions become invalid.</summary>
    public string Regenerate()
    {
        if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable(AdminAuth.EnvironmentVariable)))
            throw AppException.Conflict(
                "The admin token is supplied by the Admin__Token environment variable. Change that variable to rotate it.",
                "token_from_environment");

        lock (_sync)
        {
            var token = Generate();
            AdminSettingsFile.WriteToken(_settingsPath, token);
            _token = token;
            _logger.LogWarning("Admin token was regenerated; all existing admin sessions are now invalid.");
            return token;
        }
    }

    private static string Fingerprint(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes("restro-admin:" + token)), 0, 12);
}
