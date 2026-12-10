using System.Net;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using Xunit.Abstractions;

namespace RestroMenu.Tests;

[Collection("api")]
public class ConcurrencyTests(ApiFactory api, ITestOutputHelper output)
{
    [Fact]
    public async Task Simultaneous_first_orders_from_one_table_open_exactly_one_bill()
    {
        var admin = await api.AdminClient();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 20m);
        var customer = api.Client();

        var responses = await Task.WhenAll(Enumerable.Range(0, 20).Select(_ => Arrange.Order(customer, table.AccessToken, (item.Id, 1))));

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.Created, r.StatusCode));
        var bill = await Arrange.ActiveBill(admin, table.Id); // asserts a single active bill
        Assert.Equal(20, bill.Orders.Count);
        Assert.Equal(400m, bill.Subtotal);
    }

    [Fact]
    public async Task Orders_racing_finalization_never_slip_into_the_locked_bill()
    {
        var admin = await api.AdminClient();
        var table = await Arrange.Table(admin);
        var item = await Arrange.Item(admin, 100m);
        var customer = api.Client();
        await Arrange.PlacedOrder(customer, table.AccessToken, (item.Id, 1));
        var bill = await Arrange.ReadyBill(admin, table.Id);

        // The cashier finalizes while 20 orders arrive over the next 100 ms. Ordering and finalizing take the same
        // table lock, and new orders start in the kitchen (not ready), so exactly one of two outcomes is valid:
        //  - finalization gets the lock first: the bill locks with only the ready order and every racing order is refused;
        //  - an order gets in first: finalization is refused (food not ready) and every order joins the still-open bill.
        // Anything in between, an order slipping into a printed bill or a bill printed with unready food, is a bug.
        var finalize = admin.Post($"/api/admin/bills/{bill.Id}/finalize", new { });
        var orders = Enumerable.Range(0, 20).Select(i => After(i * 5, () => Arrange.Order(customer, table.AccessToken, (item.Id, 1)))).ToList();
        await Task.WhenAll(orders.Append(finalize));

        var final = await admin.GetJson<BillDto>($"/api/admin/bills/{bill.Id}");
        if ((await finalize).StatusCode == HttpStatusCode.OK)
        {
            output.WriteLine("Finalization got the table lock first; every racing order was refused.");
            foreach (var order in orders)
                Assert.Equal("bill_finalized", await (await order).ErrorCode(HttpStatusCode.Conflict));
            Assert.Equal(BillStatus.Finalized, final.Status);
            var only = Assert.Single(final.Orders);
            Assert.Equal(KitchenStatus.Ready, only.KitchenStatus);
            Assert.Equal(100m, final.Subtotal);
            Assert.Equal(final.Subtotal + final.TaxAmount, final.GrandTotal);
        }
        else
        {
            output.WriteLine("An order got the table lock first; finalization was refused and every order joined the open bill.");
            Assert.Equal("orders_not_ready", await (await finalize).ErrorCode(HttpStatusCode.Conflict));
            foreach (var order in orders)
                Assert.Equal(HttpStatusCode.Created, (await order).StatusCode);
            Assert.Equal(BillStatus.Open, final.Status);
            Assert.Equal(1 + orders.Count, final.Orders.Count);
            Assert.Equal(100m * (1 + orders.Count), final.Subtotal);
        }

        // And no second bill was opened behind the first one.
        var active = await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/active");
        Assert.Equal(bill.Id, Assert.Single(active, b => b.TableId == table.Id).Id);
    }

    private static async Task<T> After<T>(int milliseconds, Func<Task<T>> action)
    {
        await Task.Delay(milliseconds);
        return await action();
    }
}
