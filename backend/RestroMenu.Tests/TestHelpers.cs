using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;

namespace RestroMenu.Tests;

public static class Http
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };

    public static async Task<T> Read<T>(this HttpResponseMessage response, HttpStatusCode expected = HttpStatusCode.OK)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == expected, $"Expected {(int)expected}, got {(int)response.StatusCode}: {body}");
        return JsonSerializer.Deserialize<T>(body, Json)!;
    }

    public static async Task<T> GetJson<T>(this HttpClient client, string url) => await (await client.GetAsync(url)).Read<T>();

    public static Task<HttpResponseMessage> Post(this HttpClient client, string url, object? body = null) =>
        client.PostAsJsonAsync(url, body ?? new { }, Json);

    public static Task<HttpResponseMessage> Put(this HttpClient client, string url, object body) => client.PutAsJsonAsync(url, body, Json);

    /// <summary>Asserts an error response and returns its machine-readable `code`.</summary>
    public static async Task<string?> ErrorCode(this HttpResponseMessage response, HttpStatusCode expected)
    {
        var body = await response.Content.ReadAsStringAsync();
        Assert.True(response.StatusCode == expected, $"Expected {(int)expected}, got {(int)response.StatusCode}: {body}");
        using var doc = JsonDocument.Parse(body);
        return doc.RootElement.TryGetProperty("code", out var code) ? code.GetString() : null;
    }
}

/// <summary>Creates the menu and tables a test needs through the admin API, with unique names and numbers.</summary>
public static class Arrange
{
    private static int _nextTableNumber = 100;

    public static async Task<TableDto> Table(HttpClient admin, bool active = true)
    {
        var number = Interlocked.Increment(ref _nextTableNumber);
        var response = await admin.Post("/api/admin/tables", new { tableNumber = number, seats = 4, isActive = active });
        return await response.Read<TableDto>(HttpStatusCode.Created);
    }

    public static async Task<CategoryDto> Category(HttpClient admin)
    {
        var response = await admin.Post("/api/admin/categories", new { name = $"Category {Guid.NewGuid():N}", isActive = true });
        return await response.Read<CategoryDto>(HttpStatusCode.Created);
    }

    public static async Task<MenuItemDto> Item(HttpClient admin, int categoryId, decimal price, string? name = null, bool available = true)
    {
        var response = await admin.Post("/api/admin/menu-items", new
        {
            categoryId, name = name ?? $"Dish {Guid.NewGuid():N}"[..20], price, dietType = DietType.Veg, isAvailable = available,
        });
        return await response.Read<MenuItemDto>(HttpStatusCode.Created);
    }

    public static async Task<MenuItemDto> Item(HttpClient admin, decimal price) => await Item(admin, (await Category(admin)).Id, price);

    /// <summary>Orders the way a customer does: with the token from the table's QR code.</summary>
    public static Task<HttpResponseMessage> Order(HttpClient client, string tableToken, params (int itemId, int qty)[] lines) =>
        client.Post("/api/orders", new { tableToken, items = lines.Select(l => new { menuItemId = l.itemId, quantity = l.qty }) });

    public static async Task<OrderConfirmationDto> PlacedOrder(HttpClient client, string tableToken, params (int itemId, int qty)[] lines) =>
        await (await Order(client, tableToken, lines)).Read<OrderConfirmationDto>(HttpStatusCode.Created);

    /// <summary>The kitchen accepts and ticks every order on the table's active bill as ready, which the cashier needs before printing.</summary>
    public static async Task<BillDto> ReadyBill(HttpClient admin, int tableId)
    {
        var bill = await ActiveBill(admin, tableId);
        foreach (var order in bill.Orders.Where(o => o.Status == OrderStatus.Placed && o.KitchenStatus < KitchenStatus.Ready))
        {
            await (await admin.Post($"/api/admin/kitchen/orders/{order.Id}/accept")).Read<KitchenOrderDto>();
            await (await admin.Post($"/api/admin/kitchen/orders/{order.Id}/ready")).Read<KitchenOrderDto>();
        }
        return await ActiveBill(admin, tableId);
    }

    /// <summary>Switches a staff screen on with a fresh random token (there is one account per role).</summary>
    public static async Task<StaffUserDto> Staff(HttpClient admin, StaffRole role) =>
        await (await admin.Put($"/api/admin/staff/roles/{role}", new { token = Guid.NewGuid().ToString("N") })).Read<StaffUserDto>();

    public static async Task<BillDto> ActiveBill(HttpClient admin, int tableId)
    {
        var active = await admin.GetJson<List<ActiveBillDto>>("/api/admin/bills/active");
        var bill = Assert.Single(active, b => b.TableId == tableId);
        return await admin.GetJson<BillDto>($"/api/admin/bills/{bill.Id}");
    }
}
