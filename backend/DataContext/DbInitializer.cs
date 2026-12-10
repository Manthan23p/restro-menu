using Microsoft.EntityFrameworkCore;
using RestroMenu.Models;

namespace RestroMenu.DataContext;

/// <summary>
/// Creates/upgrades the database automatically (EF Core migrations) on startup, makes sure the settings row exists,
/// and optionally seeds a sample menu on an empty database (Seed:SampleData).
/// Tables are never seeded: the admin creates them in the first-run setup, which also gives each its QR code.
/// </summary>
public static class DbInitializer
{
    public static async Task InitializeAsync(IServiceProvider services, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DbInitializer");

        logger.LogInformation("Applying database migrations…");
        await db.Database.MigrateAsync(ct);

        // Open bills whose orders were all cancelled (left over from before bills voided themselves): void them so
        // their tables are available again.
        var emptyBills = await db.Bills
            .Where(b => b.Status == BillStatus.Open && !db.Orders.Any(o => o.BillId == b.Id && o.Status == OrderStatus.Placed))
            .ToListAsync(ct);
        foreach (var bill in emptyBills)
        {
            bill.Status = BillStatus.Voided;
            bill.Subtotal = 0;
            bill.ClosedAt = DateTime.UtcNow;
        }
        if (emptyBills.Count > 0)
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Voided {Count} empty open bill(s).", emptyBills.Count);
        }

        if (!await db.RestaurantSettings.AnyAsync(ct))
        {
            db.RestaurantSettings.Add(new RestaurantSettings
            {
                Name = "The Golden Spoon",
                Tagline = "Fresh flavours, served with love",
                Address = "12, Food Street, Your City - 380001",
                Phone = "+91 98765 43210",
                Email = "hello@goldenspoon.example",
                CurrencySymbol = "₹",
                TaxPercent = 5,
                TaxLabel = "GST",
                ReceiptFooter = "Thank you for dining with us! Please visit again.",
                ThemeKey = "modern-minimal"
            });
            await db.SaveChangesAsync(ct);
        }

        if (config.GetValue("Seed:SampleData", true) && !await db.Categories.AnyAsync(ct))
        {
            logger.LogInformation("Seeding sample menu…");
            SeedSampleData(db);
            await db.SaveChangesAsync(ct);
        }
    }

    private static string Img(string id) => $"https://images.unsplash.com/photo-{id}?auto=format&fit=crop&w=800&q=70";

    private static void SeedSampleData(AppDbContext db)
    {
        var order = 0;
        Category Cat(string name, string icon, string description, string imageId) => new()
        {
            Name = name, Icon = icon, Description = description, ImageUrl = Img(imageId), DisplayOrder = ++order, IsActive = true
        };
        MenuItem Item(string name, decimal price, DietType diet, string description, string? imageId = null) => new()
        {
            Name = name, Price = price, DietType = diet, Description = description,
            ImageUrl = imageId is null ? null : Img(imageId), IsAvailable = true
        };

        var starters = Cat("Starters", "🥟", "Small plates to begin your meal — crispy, spicy and made to share.", "1573080496219-bb080dd4f877");
        starters.Items =
        [
            Item("French Fries", 80, DietType.Veg, "Golden, crispy fries tossed in our house seasoning.", "1630384060421-cb20d0e0649d"),
            Item("Veg Samosa (2 pcs)", 90, DietType.Veg, "Flaky pastry filled with spiced potatoes and peas, served with mint chutney.", "1601050690597-df0568f70950"),
            Item("Garlic Bread", 120, DietType.Veg, "Toasted baguette with garlic butter, herbs and melted cheese.", "1619535860434-ba1d8fa12536"),
            Item("Paneer Tikka", 220, DietType.Veg, "Cottage cheese, peppers and onions marinated in tandoori spices, char-grilled.", "1567188040759-fb8a883dc6d8"),
            Item("Crispy Chicken Wings", 260, DietType.NonVeg, "Juicy wings glazed in a sticky, smoky barbecue sauce.", "1567620832903-9fc6debc209f"),
            Item("Chicken Seekh Kebab", 280, DietType.NonVeg, "Minced chicken skewers with ginger, garlic and fresh coriander.", "1599487488170-d11ec9c172f0"),
        ];

        var salads = Cat("Salads & Bowls", "🥗", "Light, fresh and colourful — crunchy greens and wholesome bowls.", "1512621776951-a57141f2eefd");
        salads.Items =
        [
            Item("Garden Fresh Salad", 140, DietType.Veg, "Mixed greens, cherry tomatoes, cucumber and a lemon-herb dressing.", "1505253716362-afaea1d3d1af"),
            Item("Greek Salad", 180, DietType.Veg, "Crisp vegetables, olives and feta with oregano vinaigrette.", "1625944230945-1b7dd3b949ab"),
            Item("Rainbow Buddha Bowl", 230, DietType.Veg, "Chickpeas, avocado, roasted veggies and quinoa with tahini.", "1512621776951-a57141f2eefd"),
            Item("Grilled Chicken Bowl", 270, DietType.NonVeg, "Herb-grilled chicken, egg, greens and corn with honey-mustard.", "1546069901-ba9599a7e63c"),
        ];

        var mains = Cat("Main Course", "🍛", "Hearty classics slow-cooked in our kitchen, best enjoyed with naan or rice.", "1546833999-b9f581a1996d");
        mains.Items =
        [
            Item("Butter Naan", 50, DietType.Veg, "Soft tandoor-baked flatbread brushed with butter."),
            Item("Dal Makhani", 200, DietType.Veg, "Black lentils simmered overnight with butter and cream.", "1585937421612-70a008356fbe"),
            Item("Veg Biryani", 240, DietType.Veg, "Fragrant basmati rice layered with vegetables and saffron.", "1563379091339-03b21ab4a4f8"),
            Item("Paneer Butter Masala", 260, DietType.Veg, "Cottage cheese in a rich, velvety tomato-cashew gravy.", "1588166524941-3bf61a9c41db"),
            Item("Special Veg Thali", 280, DietType.Veg, "A complete meal: two curries, dal, rice, roti, salad and dessert.", "1546833999-b9f581a1996d"),
            Item("Chicken Biryani", 300, DietType.NonVeg, "Dum-cooked basmati rice with tender chicken and whole spices.", "1589302168068-964664d93dc0"),
            Item("Butter Chicken", 320, DietType.NonVeg, "Tandoori chicken in a creamy, mildly spiced tomato gravy.", "1603894584373-5ac82b2ae398"),
        ];

        var pizza = Cat("Pizza", "🍕", "Stone-baked, hand-stretched dough with house-made tomato sauce.", "1513104890138-7c749659a591");
        pizza.Items =
        [
            Item("Cheese Pizza", 180, DietType.Veg, "Classic margherita with mozzarella and fresh basil.", "1574071318508-1cdbab80d002"),
            Item("Paneer Pizza", 220, DietType.Veg, "Tandoori paneer, spinach, onions and a sprinkle of chilli flakes.", "1593560708920-61dd98c46a4e"),
            Item("Farmhouse Pizza", 260, DietType.Veg, "Loaded with peppers, mushrooms, olives, corn and tomatoes.", "1565299624946-b28f40a0ae38"),
            Item("Chicken Pepperoni Pizza", 320, DietType.NonVeg, "Generous chicken pepperoni over a double-cheese base.", "1628840042765-356cda07504e"),
        ];

        var burgers = Cat("Burgers", "🍔", "Toasted brioche buns, fresh fillings and our signature sauces.", "1571091718767-18b5b1457add");
        burgers.Items =
        [
            Item("Aloo Tikki Burger", 90, DietType.Veg, "Spiced potato patty with tangy mint mayo and onions.", "1550547660-d9450f859349"),
            Item("Veg Cheese Burger", 140, DietType.Veg, "Crunchy veg patty, cheddar slice, lettuce and tomato.", "1571091718767-18b5b1457add"),
            Item("Egg & Cheese Burger", 150, DietType.Egg, "Fried egg, melted cheese and pepper mayo on a soft bun."),
            Item("Crispy Chicken Burger", 180, DietType.NonVeg, "Buttermilk fried chicken, slaw and chipotle sauce.", "1606755962773-d324e0a13086"),
            Item("Double Chicken Burger", 240, DietType.NonVeg, "Two grilled chicken patties, double cheese and caramelised onions.", "1568901346375-23c9450c58cd"),
            Item("Burger & Fries Combo", 260, DietType.NonVeg, "Our crispy chicken burger served with a side of fries.", "1561758033-d89a9ad46330"),
        ];

        var beverages = Cat("Beverages", "🥤", "Hot brews, cool coolers and thick, creamy shakes.", "1497534446932-c925b458314e");
        beverages.Items =
        [
            Item("Masala Chai", 40, DietType.Veg, "Strong tea brewed with milk, ginger and cardamom.", "1576092768241-dec231879fc3"),
            Item("Soft Drink", 60, DietType.NotApplicable, "Chilled can of your favourite fizzy drink.", "1622483767028-3f66f32aef97"),
            Item("Iced Lemon Tea", 90, DietType.Veg, "Freshly brewed tea with lemon and a hint of mint.", "1556679343-c7306c1976bc"),
            Item("Cappuccino", 110, DietType.Veg, "Double espresso topped with velvety steamed milk foam.", "1509042239860-f550ce710b93"),
            Item("Cold Coffee", 120, DietType.Veg, "Chilled, frothy coffee blended with milk and ice cream.", "1517701604599-bb29b565090c"),
            Item("Strawberry Cooler", 130, DietType.Veg, "Fresh strawberries, lime and soda over crushed ice.", "1497534446932-c925b458314e"),
            Item("Oreo Shake", 150, DietType.Veg, "Thick vanilla shake blended with Oreo cookies.", "1572490122747-3968b75cc699"),
        ];

        var desserts = Cat("Desserts", "🍨", "A sweet ending — indulgent cakes, classic sweets and ice cream.", "1565958011703-44f9829ba187");
        desserts.Items =
        [
            Item("Gulab Jamun (2 pcs)", 80, DietType.Veg, "Warm milk dumplings soaked in rose-cardamom syrup."),
            Item("Vanilla Ice Cream", 90, DietType.Veg, "Two scoops of creamy Madagascar vanilla.", "1497034825429-c343d7c6a68f"),
            Item("Chocolate Brownie", 120, DietType.Egg, "Fudgy dark-chocolate brownie, served warm.", "1606313564200-e75d5e30476c"),
            Item("Brownie with Ice Cream", 160, DietType.Egg, "Warm brownie topped with vanilla ice cream and chocolate sauce.", "1624353365286-3f8d62daad51"),
            Item("Strawberry Panna Cotta", 180, DietType.Veg, "Silky vanilla cream set with fresh strawberry compote.", "1488477181946-6428a0291777"),
            Item("Tiramisu", 200, DietType.Egg, "Coffee-soaked sponge layered with mascarpone and cocoa.", "1571877227200-a0d98ea607e9"),
            Item("Chocolate Truffle Cake", 220, DietType.Egg, "Rich layers of chocolate sponge and ganache.", "1578985545062-69928b1d9587"),
        ];

        db.Categories.AddRange(starters, salads, mains, pizza, burgers, beverages, desserts);
    }
}
