using System.Net;
using RestroMenu.Helpers;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Tests;

/// <summary>Runs on its own database where nobody has completed the first-run setup.</summary>
[Collection("fresh")]
public class SetupTests(FreshApiFactory api)
{
    [Fact]
    public async Task The_menu_stays_closed_until_setup_creates_the_tables_and_their_QR_codes()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();

        Assert.Equal("menu_not_ready", await (await customer.GetAsync("/api/menu")).ErrorCode(HttpStatusCode.Conflict));
        Assert.False((await admin.GetJson<SessionDto>("/api/admin/auth/me")).SetupCompleted);
        Assert.False((await admin.GetJson<SetupStatusDto>("/api/admin/setup")).Completed);

        Assert.Equal("validation_failed", await (await admin.Post("/api/admin/setup", new
        {
            restaurantName = "Spice Garden", tableCount = 0, currencySymbol = "₹", taxPercent = 5m,
        })).ErrorCode(HttpStatusCode.BadRequest));

        var done = await (await admin.Post("/api/admin/setup", new
        {
            restaurantName = "Spice Garden", tableCount = 6, currencySymbol = "₹", taxPercent = 5m,
        })).Read<SetupStatusDto>();
        Assert.True(done.Completed);
        Assert.Equal(6, done.TableCount);

        var tables = await admin.GetJson<List<TableDto>>("/api/admin/tables");
        Assert.Equal([1, 2, 3, 4, 5, 6], tables.Select(t => t.TableNumber));
        Assert.All(tables, t => Assert.True(AccessTokens.IsWellFormed(t.AccessToken)));
        Assert.Equal(6, tables.Select(t => t.AccessToken).Distinct().Count());

        var menu = await customer.GetJson<PublicMenuDto>("/api/menu");
        Assert.Equal("Spice Garden", menu.Restaurant.Name);
        Assert.True((await admin.GetJson<SessionDto>("/api/admin/auth/me")).SetupCompleted);

        // Each QR code opens its own table.
        var third = tables.Single(t => t.TableNumber == 3);
        Assert.Equal(3, (await customer.GetJson<PublicTableDto>($"/api/tables/{third.AccessToken}")).TableNumber);

        // Setup runs once; more tables are added from the Tables page.
        Assert.Equal("setup_already_completed", await (await admin.Post("/api/admin/setup", new
        {
            restaurantName = "Again", tableCount = 2, currencySymbol = "₹", taxPercent = 0m,
        })).ErrorCode(HttpStatusCode.Conflict));
        Assert.Equal(6, (await admin.GetJson<List<TableDto>>("/api/admin/tables")).Count);
    }
}
