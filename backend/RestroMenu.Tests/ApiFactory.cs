using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using RestroMenu.DataContext;

namespace RestroMenu.Tests;

/// <summary>
/// Runs the real API in memory against its own LocalDB database (RestroMenuDb_Tests), which is dropped and
/// re-created by the app's own migrations on every run. The application database is never touched.
/// The shared fixture completes the first-run setup so the menu is open; <see cref="FreshApiFactory"/> does not.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string TestToken = "TestToken_0123456789abcdefABCDEF"; // 32 chars, same shape as a generated token

    protected virtual string DatabaseName => "RestroMenuDb_Tests";
    protected virtual bool CompleteSetup => true;

    private string ConnectionString =>
        $"Data Source=(localdb)\\MSSQLLocalDB;Initial Catalog={DatabaseName};Integrated Security=True;" +
        "Persist Security Info=False;Pooling=False;MultipleActiveResultSets=False;Encrypt=True;TrustServerCertificate=False";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = ConnectionString,
            ["Admin:Token"] = TestToken,
            ["Seed:SampleData"] = "false",
            ["RateLimits:AdminLoginPerMinute"] = "100000",
            ["RateLimits:OrdersPerMinute"] = "100000",
        }));
    }

    public HttpClient Client() => CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });

    /// <summary>A client signed in through the same login exchange the admin link uses.</summary>
    public Task<HttpClient> AdminClient() => SignedInClient(TestToken);

    /// <summary>A client signed in with a staff member's link token.</summary>
    public async Task<HttpClient> SignedInClient(string token)
    {
        var client = Client();
        var response = await client.PostAsJsonAsync("/api/admin/auth/login", new { token });
        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        return client;
    }

    public async Task InitializeAsync()
    {
        await DropDatabaseAsync();

        // Starting the host runs the app's migrations against the empty test database.
        using var scope = Services.CreateScope();
        var connection = scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.GetConnectionString();
        if (connection is null || !connection.Contains($"Initial Catalog={DatabaseName}"))
            throw new InvalidOperationException($"Refusing to run: tests resolved '{connection}' instead of the test database.");

        if (!CompleteSetup) return;

        // First-run setup (opens the menu), then known settings for the money assertions.
        using var admin = await AdminClient();
        var setup = await admin.PostAsJsonAsync("/api/admin/setup", new { restaurantName = "Test Kitchen", tableCount = 2, currencySymbol = "₹", taxPercent = 5m });
        setup.EnsureSuccessStatusCode();
        var settings = await admin.PutAsJsonAsync("/api/admin/settings", new
        {
            name = "Test Kitchen", currencySymbol = "₹", taxPercent = 5m, taxLabel = "GST", themeKey = "modern-minimal",
        });
        settings.EnsureSuccessStatusCode();
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        Dispose();
        await DropDatabaseAsync();
    }

    private async Task DropDatabaseAsync()
    {
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlServer(ConnectionString).Options);
        await db.Database.EnsureDeletedAsync();
    }
}

[CollectionDefinition("api")]
public sealed class ApiCollection : ICollectionFixture<ApiFactory>;

/// <summary>A second API on its own database where nobody has completed the first-run setup yet.</summary>
public sealed class FreshApiFactory : ApiFactory
{
    protected override string DatabaseName => "RestroMenuDb_Tests_Fresh";
    protected override bool CompleteSetup => false;
}

[CollectionDefinition("fresh")]
public sealed class FreshCollection : ICollectionFixture<FreshApiFactory>;
