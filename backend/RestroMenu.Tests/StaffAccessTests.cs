using System.Net;
using System.Net.Http.Json;
using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Tests;

[Collection("api")]
public class StaffAccessTests(ApiFactory api)
{
    [Theory]
    [InlineData(StaffRole.Cashier, "/api/admin/bills/active")]
    [InlineData(StaffRole.Kitchen, "/api/admin/kitchen/orders")]
    [InlineData(StaffRole.Waiter, "/api/admin/waiter/orders")]
    public async Task Each_staff_link_signs_in_to_its_own_screen_only(StaffRole role, string ownScreen)
    {
        var admin = await api.AdminClient();
        var user = await Arrange.Staff(admin, role);

        var client = api.Client();
        var login = await client.PostAsJsonAsync("/api/admin/auth/login", new { token = user.AccessToken });
        Assert.Equal(role.ToString(), (await login.Read<LoginResultDto>()).Role);

        var me = await client.GetJson<SessionDto>("/api/admin/auth/me");
        Assert.Equal(role.ToString(), me.Role);
        Assert.Equal(role.ToString(), me.Name);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(ownScreen)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/admin/settings")).StatusCode); // name, currency for the screen

        string[] others = ["/api/admin/bills/active", "/api/admin/kitchen/orders", "/api/admin/waiter/orders"];
        foreach (var url in others.Where(u => u != ownScreen))
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);

        // Admin-only areas stay closed to every staff role.
        foreach (var url in new[] { "/api/admin/dashboard", "/api/admin/staff", "/api/admin/tables", "/api/admin/setup", "/api/admin/reports/daily" })
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PutAsJsonAsync("/api/admin/settings", new { name = "Hacked" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.Post("/api/admin/auth/regenerate-token")).StatusCode);
    }

    [Fact]
    public async Task The_cashier_screen_runs_the_whole_bill_once_the_kitchen_is_done()
    {
        var admin = await api.AdminClient();
        var cashier = await api.SignedInClient((await Arrange.Staff(admin, StaffRole.Cashier)).AccessToken);
        var kitchen = await api.SignedInClient((await Arrange.Staff(admin, StaffRole.Kitchen)).AccessToken);
        var waiter = await api.SignedInClient((await Arrange.Staff(admin, StaffRole.Waiter)).AccessToken);
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 200m);
        var placed = await Arrange.PlacedOrder(api.Client(), table.AccessToken, (item.Id, 1));

        var bill = Assert.Single(await cashier.GetJson<List<ActiveBillDto>>("/api/admin/bills/active"), b => b.TableId == table.Id);
        Assert.Equal("orders_not_ready", await (await cashier.Post($"/api/admin/bills/{bill.Id}/finalize", new { })).ErrorCode(HttpStatusCode.Conflict));

        var card = Assert.Single(await kitchen.GetJson<List<KitchenOrderDto>>("/api/admin/kitchen/orders"), o => o.OrderReference == placed.OrderReference);
        await (await kitchen.Post($"/api/admin/kitchen/orders/{card.Id}/accept")).Read<KitchenOrderDto>();
        await (await kitchen.Post($"/api/admin/kitchen/orders/{card.Id}/ready")).Read<KitchenOrderDto>();
        await (await waiter.Post($"/api/admin/waiter/orders/{card.Id}/take")).Read<KitchenOrderDto>();
        await (await waiter.Post($"/api/admin/waiter/orders/{card.Id}/served")).Read<KitchenOrderDto>();

        var finalized = await (await cashier.Post($"/api/admin/bills/{bill.Id}/finalize", new { paymentMethod = PaymentMethod.Cash })).Read<BillDto>();
        Assert.Equal(PaymentStatus.Paid, finalized.PaymentStatus);
        Assert.Equal(HttpStatusCode.OK, (await cashier.GetAsync($"/api/admin/bills/{bill.Id}/receipt")).StatusCode);
        await (await cashier.Post($"/api/admin/bills/{bill.Id}/close", new { })).Read<BillDto>();
    }

    [Fact]
    public async Task Admin_sets_one_token_per_screen_and_changing_it_ends_the_old_sessions()
    {
        var admin = await api.AdminClient();
        var token = "waiter-" + Guid.NewGuid().ToString("N")[..10];

        var set = await admin.PutAsJsonAsync("/api/admin/staff/roles/Waiter", new { token });
        Assert.Equal(token, (await set.Read<StaffUserDto>()).AccessToken);
        Assert.Single(await admin.GetJson<List<StaffUserDto>>("/api/admin/staff"), s => s.Role == StaffRole.Waiter);

        var waiter = api.Client();
        var login = await waiter.PostAsJsonAsync("/api/admin/auth/login", new { token });
        Assert.Equal("Waiter", (await login.Read<LoginResultDto>()).Role);
        Assert.Equal(HttpStatusCode.Forbidden, (await waiter.GetAsync("/api/admin/dashboard")).StatusCode);

        // The same token can't be given to another screen, and the admin's own token is refused.
        var clash = await admin.PutAsJsonAsync("/api/admin/staff/roles/Kitchen", new { token });
        Assert.Equal(HttpStatusCode.Conflict, clash.StatusCode);
        var adminClash = await admin.PutAsJsonAsync("/api/admin/staff/roles/Kitchen", new { token = ApiFactory.TestToken });
        Assert.Equal(HttpStatusCode.Conflict, adminClash.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/staff/roles/Kitchen", new { token = "bad token!" })).StatusCode);

        // A new token replaces the old one: still one waiter account, and the old session and link stop working.
        var changed = "waiter-" + Guid.NewGuid().ToString("N")[..10];
        (await admin.PutAsJsonAsync("/api/admin/staff/roles/Waiter", new { token = changed })).EnsureSuccessStatusCode();
        Assert.Single(await admin.GetJson<List<StaffUserDto>>("/api/admin/staff"), s => s.Role == StaffRole.Waiter);
        Assert.Equal(HttpStatusCode.Unauthorized, (await waiter.GetAsync("/api/admin/waiter/orders")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await api.Client().PostAsJsonAsync("/api/admin/auth/login", new { token })).StatusCode);

        // Removing the screen's access.
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/api/admin/staff/roles/Waiter")).StatusCode);
        Assert.DoesNotContain(await admin.GetJson<List<StaffUserDto>>("/api/admin/staff"), s => s.Role == StaffRole.Waiter);
        Assert.Equal(HttpStatusCode.Unauthorized, (await api.Client().PostAsJsonAsync("/api/admin/auth/login", new { token = changed })).StatusCode);
    }
}
