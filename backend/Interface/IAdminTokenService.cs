namespace RestroMenu.Interface;

/// <summary>Owns the secret admin link token: validation, first-run generation and regeneration.</summary>
public interface IAdminTokenService
{
    /// <summary>Public address of the frontend, used to build admin links.</summary>
    string FrontendUrl { get; }

    /// <summary>Non-reversible fingerprint of the current token, stored in the admin session cookie.</summary>
    string CurrentFingerprint { get; }

    /// <summary>Constant-time comparison of a candidate token with the configured one.</summary>
    bool Validate(string? candidate);

    /// <summary>Generates and saves a token when none (or a malformed one) is configured.</summary>
    void EnsureConfigured();

    /// <summary>Creates, saves and returns a new token; every existing admin session becomes invalid.</summary>
    string Regenerate();
}
