using RestroMenu.Services;

namespace RestroMenu.Helpers;

/// <summary>
/// Command-line helpers:
///   dotnet run -- --regenerate-admin-token   (creates a new token, saves it, prints the admin URL)
///   dotnet run -- --show-admin-url           (prints the admin URL for the configured token)
/// </summary>
public static class AdminTokenCli
{
    public static bool TryHandle(string[] args, string contentRoot, IConfiguration configuration)
    {
        var frontend = (configuration["App:FrontendUrl"] ?? "http://localhost:3000").TrimEnd('/');

        if (args.Contains("--regenerate-admin-token", StringComparer.OrdinalIgnoreCase))
        {
            var token = AdminTokenService.Generate();
            AdminSettingsFile.WriteToken(Path.Combine(contentRoot, "appsettings.json"), token);
            Console.WriteLine("New admin token saved to appsettings.json (Admin:Token).");
            Console.WriteLine($"Admin URL: {frontend}/{token}");
            Console.WriteLine("Restart is not required; all previous admin sessions are now invalid.");
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable(AdminAuth.EnvironmentVariable)))
                Console.WriteLine("WARNING: Admin__Token environment variable is set and overrides appsettings.json.");
            return true;
        }

        if (args.Contains("--show-admin-url", StringComparer.OrdinalIgnoreCase))
        {
            var token = configuration["Admin:Token"];
            Console.WriteLine(AdminTokenService.IsWellFormed(token)
                ? $"Admin URL: {frontend}/{token}"
                : "No valid admin token configured yet. Start the API once (it generates one) or run with --regenerate-admin-token.");
            return true;
        }

        return false;
    }
}
