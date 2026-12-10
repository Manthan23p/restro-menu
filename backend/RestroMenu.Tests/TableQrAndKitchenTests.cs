using System.Net.Http.Json;
using System.Net;
using RestroMenu.Helpers;
using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Tests;

[Collection("api")]
public class TableQrAndKitchenTests(ApiFactory api)
{
    [Fact]
    public async Task Each_table_is_reached_only_through_its_own_exact_QR_token()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var a = await Arrange.Table(admin);
        var b = await Arrange.Table(admin);

        Assert.True(AccessTokens.IsWellFormed(a.AccessToken));
        Assert.NotEqual(a.AccessToken, b.AccessToken);
        Assert.Equal(a.TableNumber, (await customer.GetJson<PublicTableDto>($"/api/tables/{a.AccessToken}")).TableNumber);

        // Tokens match exactly: a case-changed copy, a random token or a table number is not a table.
        var caseChanged = new string(a.AccessToken.Select(c => char.IsUpper(c) ? char.ToLowerInvariant(c) : char.ToUpperInvariant(c)).ToArray());
        if (caseChanged != a.AccessToken)
            Assert.Equal("table_not_found", await (await customer.GetAsync($"/api/tables/{caseChanged}")).ErrorCode(HttpStatusCode.NotFound));
        Assert.Equal("table_not_found", await (await customer.GetAsync($"/api/tables/{AccessTokens.New()}")).ErrorCode(HttpStatusCode.NotFound));
        Assert.Equal("table_not_found", await (await customer.GetAsync($"/api/tables/{a.TableNumber}")).ErrorCode(HttpStatusCode.NotFound));
    }

    [Fact]
    public async Task Regenerating_a_QR_code_retires_the_old_one_but_keeps_the_bill()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 50m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));

        var renewed = await (await admin.Post($"/api/admin/tables/{table.Id}/regenerate-token")).Read<TableDto>();
        Assert.NotEqual(table.AccessToken, renewed.AccessToken);

        Assert.Equal("table_not_found", await (await customer.GetAsync($"/api/tables/{table.AccessToken}")).ErrorCode(HttpStatusCode.NotFound));
        Assert.Equal("table_not_found", await (await Arrange.Order(customer, table.AccessToken, (item.Id, 1))).ErrorCode(HttpStatusCode.NotFound));

        await Arrange.PlacedOrder(customer, renewed.AccessToken, (item.Id, 2));
        Assert.Equal(2, (await Arrange.ActiveBill(admin, table.Id)).Orders.Count);
    }

    [Fact]
    public async Task My_orders_shows_the_whole_table_bill_and_nothing_from_other_tables()
    {
        var admin = await api.AdminClient();
        var phone1 = api.Client();
        var phone2 = api.Client();
        var stranger = api.Client();
        var table = await Arrange.Table(admin);
        var other = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 100m);

        var first = await Arrange.PlacedOrder(phone1, table.AccessToken, (item.Id, 1));
        var second = await Arrange.PlacedOrder(phone2, table.AccessToken, (item.Id, 2));
        var elsewhere = await Arrange.PlacedOrder(stranger, other.AccessToken, (item.Id, 3));

        // Everyone at the table sees both orders, whichever phone placed them.
        var view = await phone1.GetJson<TableOrdersDto>($"/api/tables/{table.AccessToken}/orders");
        Assert.Equal(table.TableNumber, view.TableNumber);
        Assert.Equal(BillStatus.Open, view.BillStatus);
        Assert.Equal(300m, view.Subtotal);
        Assert.Equal([second.OrderReference, first.OrderReference], view.Orders.Select(o => o.OrderReference));
        Assert.All(view.Orders, o => Assert.Equal(KitchenStatus.New, o.KitchenStatus));
        Assert.DoesNotContain(view.Orders, o => o.OrderReference == elsewhere.OrderReference);

        // Kitchen progress shows up for the customer.
        var bill = await Arrange.ReadyBill(admin, table.Id);
        view = await phone2.GetJson<TableOrdersDto>($"/api/tables/{table.AccessToken}/orders");
        Assert.All(view.Orders, o => Assert.Equal(KitchenStatus.Ready, o.KitchenStatus));

        var finalized = await (await admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { })).Read<BillDto>();
        view = await phone2.GetJson<TableOrdersDto>($"/api/tables/{table.AccessToken}/orders");
        Assert.Equal(BillStatus.Finalized, view.BillStatus);
        Assert.Equal(finalized.BillNumber, view.BillNumber);
        Assert.Equal(finalized.GrandTotal, view.GrandTotal);

        // After staff open a new session, the next guests at this table start with an empty list.
        await (await admin.Post($"/api/admin/bills/{bill.Id}/close", new { paymentMethod = PaymentMethod.Cash })).Read<BillDto>();
        view = await phone1.GetJson<TableOrdersDto>($"/api/tables/{table.AccessToken}/orders");
        Assert.Null(view.BillStatus);
        Assert.Empty(view.Orders);
    }

    [Fact]
    public async Task A_bill_cannot_be_printed_until_the_kitchen_marks_every_order_ready()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 60m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        var bill = await Arrange.ActiveBill(admin, table.Id);
        var active = Assert.Single(await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/active"), b => b.Id == bill.Id);
        Assert.Equal(2, active.PreparingCount);

        var finalize = () => admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { });
        Assert.Equal("orders_not_ready", await (await finalize()).ErrorCode(HttpStatusCode.Conflict));

        await (await admin.Post($"/api/admin/kitchen/orders/{bill.Orders[0].Id}/accept")).Read<KitchenOrderDto>();
        await (await admin.Post($"/api/admin/kitchen/orders/{bill.Orders[0].Id}/ready")).Read<KitchenOrderDto>();
        Assert.Equal("orders_not_ready", await (await finalize()).ErrorCode(HttpStatusCode.Conflict));

        // Accepted but still cooking is not enough either.
        await (await admin.Post($"/api/admin/kitchen/orders/{bill.Orders[1].Id}/accept")).Read<KitchenOrderDto>();
        Assert.Equal("orders_not_ready", await (await finalize()).ErrorCode(HttpStatusCode.Conflict));

        await (await admin.Post($"/api/admin/kitchen/orders/{bill.Orders[1].Id}/ready")).Read<KitchenOrderDto>();
        var finalized = await (await finalize()).Read<BillDto>();
        Assert.Equal(BillStatus.Finalized, finalized.Status);

        // A printed bill's orders can't be sent back to the kitchen.
        Assert.Equal("bill_not_open", await (await admin.Post($"/api/admin/kitchen/orders/{bill.Orders[0].Id}/undo-ready")).ErrorCode(HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Orders_move_from_the_kitchen_screen_to_the_waiter_screen_and_off_it()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 30m);
        var placed = await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 2));
        var mistake = await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 9));
        var bill = await Arrange.ActiveBill(admin, table.Id);
        var orderId = bill.Orders.Single(o => o.OrderReference == placed.OrderReference).Id;
        var mistakeId = bill.Orders.Single(o => o.OrderReference == mistake.OrderReference).Id;
        await (await admin.Post($"/api/admin/orders/{mistakeId}/cancel")).Read<OrderDto>();

        var kitchen = await admin.GetJson<List<KitchenOrderDto>>("/api/admin/kitchen/orders");
        var card = Assert.Single(kitchen, o => o.Id == orderId);
        Assert.Equal(table.TableNumber, card.TableNumber);
        Assert.Equal(2, Assert.Single(card.Items).Quantity);
        Assert.DoesNotContain(kitchen, o => o.Id == mistakeId); // cancelled orders never reach the kitchen
        Assert.Equal("order_cancelled", await (await admin.Post($"/api/admin/kitchen/orders/{mistakeId}/ready")).ErrorCode(HttpStatusCode.Conflict));

        // A waiter can't serve what the kitchen hasn't finished.
        Assert.Equal("order_not_ready", await (await admin.Post($"/api/admin/waiter/orders/{orderId}/served")).ErrorCode(HttpStatusCode.Conflict));

        // The kitchen accepts first: the order stays on its screen, now in progress.
        Assert.Equal("order_not_accepted", await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/ready")).ErrorCode(HttpStatusCode.Conflict));
        var accepted = await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/accept")).Read<KitchenOrderDto>();
        Assert.Equal(KitchenStatus.Preparing, accepted.KitchenStatus);
        Assert.Contains(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/kitchen/orders"), o => o.Id == orderId && o.KitchenStatus == KitchenStatus.Preparing);
        Assert.DoesNotContain(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/waiter/orders"), o => o.Id == orderId);

        // Ready (twice: a second kitchen screen tapping too is harmless) → off the kitchen screen, onto the waiter's.
        await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/ready")).Read<KitchenOrderDto>();
        var again = await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/ready")).Read<KitchenOrderDto>();
        Assert.Equal(KitchenStatus.Ready, again.KitchenStatus);
        Assert.DoesNotContain(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/kitchen/orders"), o => o.Id == orderId);
        Assert.Contains(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/waiter/orders"), o => o.Id == orderId);

        // Undo puts it back in the kitchen; ready again; then the waiter takes it and marks it served.
        await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/undo-ready")).Read<KitchenOrderDto>();
        Assert.Contains(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/kitchen/orders"), o => o.Id == orderId);
        await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/ready")).Read<KitchenOrderDto>();

        Assert.Equal("order_not_taken", await (await admin.Post($"/api/admin/waiter/orders/{orderId}/served")).ErrorCode(HttpStatusCode.Conflict));
        var taken = await (await admin.Post($"/api/admin/waiter/orders/{orderId}/take")).Read<KitchenOrderDto>();
        Assert.Equal(KitchenStatus.Taken, taken.KitchenStatus);
        Assert.Contains(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/waiter/orders"), o => o.Id == orderId && o.KitchenStatus == KitchenStatus.Taken);
        Assert.Equal("order_taken", await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/undo-ready")).ErrorCode(HttpStatusCode.Conflict));

        var served = await (await admin.Post($"/api/admin/waiter/orders/{orderId}/served")).Read<KitchenOrderDto>();
        Assert.Equal(KitchenStatus.Served, served.KitchenStatus);
        Assert.DoesNotContain(await admin.GetJson<List<KitchenOrderDto>>("/api/admin/waiter/orders"), o => o.Id == orderId);
        Assert.Equal("order_served", await (await admin.Post($"/api/admin/kitchen/orders/{orderId}/undo-ready")).ErrorCode(HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Floor_plan_saves_positions_and_seats_and_unlisted_tables_leave_the_floor()
    {
        var admin = await api.AdminClient();
        var tables = await admin.GetJson<List<TableDto>>("/api/admin/tables");
        var (a, b) = (tables[0], tables[1]);

        var saved = await (await admin.PutAsJsonAsync("/api/admin/tables/layout", new
        {
            tables = new object[] { new { id = a.Id, x = 4, y = 6, rotated = true, seats = 6 }, new { id = b.Id, x = 20, y = 0, rotated = false } }
        })).Read<List<TableDto>>();
        var placedA = saved.Single(t => t.Id == a.Id);
        Assert.Equal(new TableLayoutDto(4, 6, true), placedA.Layout);
        Assert.Equal(6, placedA.Seats);
        Assert.Equal(new TableLayoutDto(20, 0, false), saved.Single(t => t.Id == b.Id).Layout);

        // Leaving a table out takes it off the floor; its seats and everything else stay.
        saved = await (await admin.PutAsJsonAsync("/api/admin/tables/layout", new { tables = new[] { new { id = b.Id, x = 8, y = 8, rotated = false } } })).Read<List<TableDto>>();
        Assert.Null(saved.Single(t => t.Id == a.Id).Layout);
        Assert.Equal(6, saved.Single(t => t.Id == a.Id).Seats);
        Assert.Equal(a.AccessToken, saved.Single(t => t.Id == a.Id).AccessToken);

        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync("/api/admin/tables/layout", new { tables = new[] { new { id = 999_999, x = 0, y = 0, rotated = false } } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/tables/layout", new { tables = new[] { new { id = b.Id, x = -1, y = 0, rotated = false } } })).StatusCode);

        await admin.PutAsJsonAsync("/api/admin/tables/layout", new { tables = Array.Empty<object>() });
    }
}
