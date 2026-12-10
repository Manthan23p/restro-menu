using System.Net;
using System.Net.Http.Json;
using RestroMenu.Helpers;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;

namespace RestroMenu.Tests;

[Collection("api")]
public class OrderingAndBillingTests(ApiFactory api)
{
    [Fact]
    public async Task Menu_lists_each_category_with_items_sorted_by_ascending_price()
    {
        var admin = await api.AdminClient();
        var category = await Arrange.Category(admin);
        foreach (var price in new[] { 300m, 100m, 250m, 99.5m })
            await Arrange.Item(admin, category.Id, price);

        var menu = await api.Client().GetJson<PublicMenuDto>("/api/menu");
        var page = Assert.Single(menu.Categories, c => c.Id == category.Id);
        Assert.Equal([99.5m, 100m, 250m, 300m], page.Items.Select(i => i.Price));
    }

    [Fact]
    public async Task Orders_from_one_table_share_one_bill_and_keep_the_price_charged_at_order_time()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var category = await Arrange.Category(admin);
        var pizza = await Arrange.Item(admin, category.Id, 180m, "Test Pizza");
        var tea = await Arrange.Item(admin, category.Id, 50m, "Test Tea");

        var first = await Arrange.PlacedOrder(customer, table.AccessToken, (pizza.Id, 2));
        Assert.Equal(1, first.OrdersOnBill);

        // Price change applies to new orders only.
        var update = await admin.Put($"/api/admin/menu-items/{pizza.Id}", new
        {
            categoryId = category.Id, name = pizza.Name, price = 199m, dietType = DietType.Veg, isAvailable = true,
        });
        Assert.Equal(HttpStatusCode.OK, update.StatusCode);

        var second = await Arrange.PlacedOrder(customer, table.AccessToken, (pizza.Id, 1), (tea.Id, 1));
        Assert.Equal(2, second.OrdersOnBill);
        Assert.NotEqual(first.OrderReference, second.OrderReference);

        var bill = await Arrange.ActiveBill(admin, table.Id);
        Assert.Equal(BillStatus.Open, bill.Status);
        Assert.Equal(2, bill.Orders.Count);
        Assert.Equal(180m, Assert.Single(bill.Orders.Single(o => o.OrderReference == first.OrderReference).Items).UnitPrice);
        Assert.Contains(bill.Lines, l => l.MenuItemId == pizza.Id && l.UnitPrice == 180m && l.Quantity == 2 && l.LineTotal == 360m);
        Assert.Contains(bill.Lines, l => l.MenuItemId == pizza.Id && l.UnitPrice == 199m && l.Quantity == 1);
        Assert.Equal(360m + 199m + 50m, bill.Subtotal);
        Assert.True(bill.IsEstimate);
    }

    [Fact]
    public async Task Retrying_with_the_same_client_request_id_places_the_order_once()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 120m);
        var body = new { tableToken = table.AccessToken, items = new[] { new { menuItemId = item.Id, quantity = 1 } }, clientRequestId = Guid.NewGuid() };

        var first = await (await customer.Post("/api/orders", body)).Read<OrderConfirmationDto>(HttpStatusCode.Created);
        var retry = await customer.Post("/api/orders", body);
        Assert.True(retry.IsSuccessStatusCode);
        var again = await retry.Read<OrderConfirmationDto>(retry.StatusCode);

        Assert.Equal(first.OrderReference, again.OrderReference);
        Assert.Single((await Arrange.ActiveBill(admin, table.Id)).Orders);
    }

    [Fact]
    public async Task Finalizing_locks_the_bill_until_staff_open_a_new_session()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 100m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 3));
        var open = await Arrange.ReadyBill(admin, table.Id);

        var finalized = await (await admin.Post($"/api/admin/bills/{open.Id}/finalize", new
        {
            discountType = DiscountType.Percent, discountValue = 10m, expectedVersion = open.Version,
        })).Read<BillDto>();

        Assert.Equal(BillStatus.Finalized, finalized.Status);
        Assert.StartsWith("INV-", finalized.BillNumber);
        Assert.False(finalized.IsEstimate);
        Assert.Equal(300m, finalized.Subtotal);
        Assert.Equal(30m, finalized.DiscountAmount);
        Assert.Equal(13.50m, finalized.TaxAmount);   // 5% of 270
        Assert.Equal(283.50m, finalized.GrandTotal);
        Assert.Equal(PaymentStatus.Unpaid, finalized.PaymentStatus);

        // Customers are told to contact staff; the locked bill does not change.
        var late = await Arrange.Order(customer, table.AccessToken, (item.Id, 1));
        Assert.Equal("bill_finalized", await late.ErrorCode(HttpStatusCode.Conflict));
        Assert.Equal(300m, (await admin.GetJson<BillDto>($"/api/admin/bills/{open.Id}")).Subtotal);

        Assert.Equal(HttpStatusCode.Conflict, (await admin.Post($"/api/admin/bills/{open.Id}/finalize", new { })).StatusCode);
        Assert.Equal("bill_unpaid", await (await admin.Post($"/api/admin/bills/{open.Id}/close", new { })).ErrorCode(HttpStatusCode.Conflict));

        var closed = await (await admin.Post($"/api/admin/bills/{open.Id}/close", new { paymentMethod = PaymentMethod.Upi })).Read<BillDto>();
        Assert.Equal(BillStatus.Closed, closed.Status);
        Assert.Equal(PaymentStatus.Paid, closed.PaymentStatus);
        Assert.Equal(283.50m, closed.GrandTotal); // closing never recalculates

        // New session: the next order starts a fresh bill.
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        var next = await Arrange.ActiveBill(admin, table.Id);
        Assert.NotEqual(open.Id, next.Id);
        Assert.Null(next.BillNumber);
        Assert.Single(next.Orders);
    }

    [Fact]
    public async Task Finalizing_a_bill_that_changed_since_it_was_reviewed_is_refused()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 75m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        var reviewed = await Arrange.ReadyBill(admin, table.Id);

        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 2)); // arrives while the cashier looks at the bill

        var response = await admin.Post($"/api/admin/bills/{reviewed.Id}/finalize", new { expectedVersion = reviewed.Version });
        Assert.Equal("bill_changed", await response.ErrorCode(HttpStatusCode.Conflict));
        var bill = await admin.GetJson<BillDto>($"/api/admin/bills/{reviewed.Id}");
        Assert.Equal(BillStatus.Open, bill.Status);
        Assert.Equal(225m, bill.Subtotal);
    }

    [Fact]
    public async Task Cancelled_orders_are_left_out_of_the_bill()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 40m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        var mistake = await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 5));

        var bill = await Arrange.ActiveBill(admin, table.Id);
        var order = bill.Orders.Single(o => o.OrderReference == mistake.OrderReference);
        Assert.Equal(HttpStatusCode.OK, (await admin.Post($"/api/admin/orders/{order.Id}/cancel")).StatusCode);
        Assert.Equal("order_cancelled", await (await admin.Post($"/api/admin/orders/{order.Id}/cancel")).ErrorCode(HttpStatusCode.Conflict));
        bill = await Arrange.ReadyBill(admin, table.Id);

        var finalized = await (await admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { })).Read<BillDto>();
        Assert.Equal(40m, finalized.Subtotal);
        Assert.Equal(42m, finalized.GrandTotal);
        Assert.Equal(1, Assert.Single(finalized.Lines).Quantity);
    }

    [Fact]
    public async Task Marking_an_open_bill_as_paid_finalizes_and_closes_it_and_it_stays_on_todays_list()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 100m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 2));
        var bill = await Arrange.ReadyBill(admin, table.Id);

        // Closing in one step needs to know how the customer paid.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { closeSession = true })).StatusCode);

        var paid = await (await admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { paymentMethod = PaymentMethod.Upi, closeSession = true })).Read<BillDto>();
        Assert.Equal(BillStatus.Closed, paid.Status);
        Assert.Equal(PaymentStatus.Paid, paid.PaymentStatus);
        Assert.NotNull(paid.BillNumber);
        Assert.NotNull(paid.ClosedAt);
        Assert.All(paid.Orders, o => Assert.Equal(KitchenStatus.Served, o.KitchenStatus)); // nothing stays "ready" on a closed bill
        Assert.Equal(TableStatus.Available, (await admin.GetJson<TableDto>($"/api/admin/tables/{table.Id}")).Status);

        // Off the active list, still on today's list for the end-of-day check.
        Assert.DoesNotContain(await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/active"), b => b.Id == bill.Id);
        var today = Assert.Single(await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/today"), b => b.Id == bill.Id);
        Assert.Equal(BillStatus.Closed, today.Status);
        Assert.Equal(paid.GrandTotal, today.GrandTotal);

        // The table takes new guests straight away, on a new bill that is on today's list too.
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        var next = await Arrange.ActiveBill(admin, table.Id);
        Assert.NotEqual(bill.Id, next.Id);
        Assert.Contains(await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/today"), b => b.Id == next.Id && b.Status == BillStatus.Open);
    }

    [Fact]
    public async Task Cancelling_the_last_order_voids_the_bill_and_frees_the_table()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 40m);
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 2));
        var bill = await Arrange.ActiveBill(admin, table.Id);

        // One of two cancelled: the bill stays open with the other order.
        await admin.Post($"/api/admin/orders/{bill.Orders[0].Id}/cancel");
        Assert.Equal(BillStatus.Open, (await admin.GetJson<BillDto>($"/api/admin/bills/{bill.Id}")).Status);

        // The last one cancelled: the bill is voided by itself and the table is available.
        var cancelled = await (await admin.Post($"/api/admin/orders/{bill.Orders[1].Id}/cancel")).Read<OrderDto>();
        Assert.Equal(BillStatus.Voided, cancelled.BillStatus);
        var voided = await admin.GetJson<BillDto>($"/api/admin/bills/{bill.Id}");
        Assert.Equal(BillStatus.Voided, voided.Status);
        Assert.Equal(0m, voided.Subtotal);
        Assert.DoesNotContain(await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/active"), b => b.TableId == table.Id);
        Assert.Equal(TableStatus.Available, (await admin.GetJson<TableDto>($"/api/admin/tables/{table.Id}")).Status);
        Assert.Empty((await customer.GetJson<TableOrdersDto>($"/api/tables/{table.AccessToken}/orders")).Orders);

        // The next order simply opens a new bill.
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        Assert.NotEqual(bill.Id, (await Arrange.ActiveBill(admin, table.Id)).Id);
    }

    [Fact]
    public async Task Orders_are_validated()
    {
        var admin = await api.AdminClient();
        var customer = api.Client();
        var table = await Arrange.Table(admin);
        var inactive = await Arrange.Table(admin, active: false);
        var item = await Arrange.Item(admin, 60m);
        var soldOut = await Arrange.Item(admin, 60m);
        await admin.PatchAsJsonAsync($"/api/admin/menu-items/{soldOut.Id}/availability", new { value = false });

        Assert.Equal("validation_failed", await (await customer.Post("/api/orders", new { tableToken = table.AccessToken, items = Array.Empty<object>() })).ErrorCode(HttpStatusCode.BadRequest));
        Assert.Equal("validation_failed", await (await customer.Post("/api/orders", new { items = new[] { new { menuItemId = item.Id, quantity = 1 } } })).ErrorCode(HttpStatusCode.BadRequest));
        Assert.Equal("validation_failed", await (await Arrange.Order(customer, table.AccessToken, (item.Id, 0))).ErrorCode(HttpStatusCode.BadRequest));
        Assert.Equal("validation_failed", await (await Arrange.Order(customer, table.AccessToken, (item.Id, 101))).ErrorCode(HttpStatusCode.BadRequest));
        Assert.Equal("table_inactive", await (await Arrange.Order(customer, inactive.AccessToken, (item.Id, 1))).ErrorCode(HttpStatusCode.Conflict));
        Assert.Equal("items_unavailable", await (await Arrange.Order(customer, table.AccessToken, (item.Id, 1), (soldOut.Id, 1))).ErrorCode(HttpStatusCode.Conflict));
        Assert.Equal("table_not_found", await (await Arrange.Order(customer, AccessTokens.New(), (item.Id, 1))).ErrorCode(HttpStatusCode.NotFound));
        Assert.Equal("table_not_found", await (await Arrange.Order(customer, "not-a-qr-token", (item.Id, 1))).ErrorCode(HttpStatusCode.NotFound));

        // Nothing was billed by the rejected attempts.
        var active = await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/active");
        Assert.DoesNotContain(active, b => b.TableId == table.Id || b.TableId == inactive.Id);
    }

    [Fact]
    public async Task A_table_with_an_active_bill_cannot_be_deleted_and_table_numbers_are_unique()
    {
        var admin = await api.AdminClient();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 10m);
        await Arrange.PlacedOrder(api.Client(), table.AccessToken, (item.Id, 1));

        Assert.Equal(HttpStatusCode.Conflict, (await admin.DeleteAsync($"/api/admin/tables/{table.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.Post("/api/admin/tables", new { tableNumber = table.TableNumber })).StatusCode);

        var bill = await Arrange.ReadyBill(admin, table.Id);
        await (await admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { paymentMethod = PaymentMethod.Cash })).Read<BillDto>();
        await (await admin.Post($"/api/admin/bills/{bill.Id}/close", new { })).Read<BillDto>();

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/tables/{table.Id}")).StatusCode);
        Assert.Equal("table_not_found", await (await api.Client().GetAsync($"/api/tables/{table.AccessToken}")).ErrorCode(HttpStatusCode.NotFound));
    }

    [Fact]
    public async Task Money_is_rounded_half_away_from_zero_like_the_receipt()
    {
        var admin = await api.AdminClient();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 1052.10m); // 5% tax = 52.605 → 52.61
        await Arrange.PlacedOrder(api.Client(), table.AccessToken, (item.Id, 1));
        var bill = await Arrange.ReadyBill(admin, table.Id);

        var finalized = await (await admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { })).Read<BillDto>();
        Assert.Equal(52.61m, finalized.TaxAmount);
        Assert.Equal(1104.71m, finalized.GrandTotal);
    }
}
