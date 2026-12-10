using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using RestroMenu.Models;

namespace RestroMenu.DataContext;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public const string BillNumberSequence = "BillNumbers";

    public DbSet<Category> Categories => Set<Category>();
    public DbSet<MenuItem> MenuItems => Set<MenuItem>();
    public DbSet<RestaurantTable> RestaurantTables => Set<RestaurantTable>();
    public DbSet<Bill> Bills => Set<Bill>();
    public DbSet<BillItem> BillItems => Set<BillItem>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<RestaurantSettings> RestaurantSettings => Set<RestaurantSettings>();
    public DbSet<StaffUser> StaffUsers => Set<StaffUser>();

    protected override void ConfigureConventions(ModelConfigurationBuilder builder)
    {
        // All timestamps are stored as UTC and read back with Kind=Utc so JSON carries a "Z" suffix.
        builder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        builder.Properties<decimal>().HavePrecision(12, 2);
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasSequence<int>(BillNumberSequence).StartsAt(1001).IncrementsBy(1);

        b.Entity<Category>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.Description).HasMaxLength(500);
            e.Property(x => x.ImageUrl).HasMaxLength(500);
            e.Property(x => x.Icon).HasMaxLength(16);
            e.HasIndex(x => x.Name).IsUnique().HasFilter("[IsDeleted] = 0");
            e.HasIndex(x => new { x.IsDeleted, x.IsActive, x.DisplayOrder });
        });

        b.Entity<MenuItem>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(150).IsRequired();
            e.Property(x => x.Description).HasMaxLength(1000);
            e.Property(x => x.ImageUrl).HasMaxLength(500);
            e.Property(x => x.Price).HasPrecision(10, 2);
            e.HasOne(x => x.Category).WithMany(c => c.Items)
                .HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict);
            // Supports the default "ascending price within category" menu ordering.
            e.HasIndex(x => new { x.CategoryId, x.IsDeleted, x.Price });
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_MenuItems_Price", "[Price] >= 0");
                t.HasCheckConstraint("CK_MenuItems_DietType", "[DietType] BETWEEN 0 AND 3");
            });
        });

        b.Entity<RestaurantTable>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            // Binary collation: tokens match exactly, case included (the default collation is case-insensitive).
            e.Property(x => x.AccessToken).HasMaxLength(32).IsUnicode(false).UseCollation("Latin1_General_100_BIN2").IsRequired();
            e.HasIndex(x => x.AccessToken).IsUnique();
            e.HasIndex(x => x.TableNumber).IsUnique().HasFilter("[IsDeleted] = 0");
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_RestaurantTables_TableNumber", "[TableNumber] > 0");
                t.HasCheckConstraint("CK_RestaurantTables_Seats", "[Seats] IS NULL OR [Seats] > 0");
            });
        });

        b.Entity<Bill>(e =>
        {
            e.Property(x => x.BillNumber).HasMaxLength(30);
            e.Property(x => x.DiscountPercent).HasPrecision(5, 2);
            e.Property(x => x.TaxPercent).HasPrecision(5, 2);
            e.Property(x => x.RowVersion).IsRowVersion();
            e.HasOne(x => x.Table).WithMany(t => t.Bills)
                .HasForeignKey(x => x.RestaurantTableId).OnDelete(DeleteBehavior.Restrict);

            // The core business rule: a table can have at most ONE active (Open or Finalized-but-not-closed) bill.
            e.HasIndex(x => x.RestaurantTableId).IsUnique()
                .HasFilter("[Status] < 2").HasDatabaseName("UX_Bills_OneActivePerTable");
            e.HasIndex(x => x.BillNumber).IsUnique().HasFilter("[BillNumber] IS NOT NULL");
            e.HasIndex(x => new { x.Status, x.FinalizedAt });
            e.HasIndex(x => new { x.RestaurantTableId, x.OpenedAt });

            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Bills_Status", "[Status] BETWEEN 0 AND 3");
                t.HasCheckConstraint("CK_Bills_Amounts",
                    "[Subtotal] >= 0 AND [DiscountAmount] >= 0 AND [TaxAmount] >= 0 AND [GrandTotal] >= 0 AND [DiscountAmount] <= [Subtotal]");
                t.HasCheckConstraint("CK_Bills_TaxPercent", "[TaxPercent] BETWEEN 0 AND 100");
                t.HasCheckConstraint("CK_Bills_DiscountPercent", "[DiscountPercent] IS NULL OR [DiscountPercent] BETWEEN 0 AND 100");
                // A finalized/closed bill must carry its finalization time and number.
                t.HasCheckConstraint("CK_Bills_FinalizedState",
                    "[Status] NOT IN (1, 2) OR ([FinalizedAt] IS NOT NULL AND [BillNumber] IS NOT NULL)");
                t.HasCheckConstraint("CK_Bills_ClosedState", "[Status] < 2 OR [ClosedAt] IS NOT NULL");
                // Only finalized/closed bills can be paid.
                t.HasCheckConstraint("CK_Bills_PaidState",
                    "[PaymentStatus] = 0 OR ([Status] IN (1, 2) AND [PaidAt] IS NOT NULL AND [PaymentMethod] IS NOT NULL)");
            });
        });

        b.Entity<BillItem>(e =>
        {
            e.Property(x => x.ItemName).HasMaxLength(150).IsRequired();
            e.Property(x => x.UnitPrice).HasPrecision(10, 2);
            e.HasOne(x => x.Bill).WithMany(x => x.Items).HasForeignKey(x => x.BillId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.MenuItem).WithMany().HasForeignKey(x => x.MenuItemId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_BillItems_Quantity", "[Quantity] > 0");
                t.HasCheckConstraint("CK_BillItems_LineTotal", "[UnitPrice] >= 0 AND [LineTotal] = [UnitPrice] * [Quantity]");
            });
        });

        b.Entity<Order>(e =>
        {
            e.Property(x => x.OrderReference).HasMaxLength(20).IsRequired();
            e.Property(x => x.Note).HasMaxLength(300);
            e.HasOne(x => x.Bill).WithMany(x => x.Orders).HasForeignKey(x => x.BillId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => x.OrderReference).IsUnique();
            e.HasIndex(x => x.ClientRequestId).IsUnique().HasFilter("[ClientRequestId] IS NOT NULL");
            e.HasIndex(x => x.PlacedAt);
            e.HasIndex(x => new { x.Status, x.KitchenStatus }); // kitchen and waiter queues
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_Orders_Status", "[Status] IN (0, 1)");
                t.HasCheckConstraint("CK_Orders_KitchenStatus", "[KitchenStatus] IN (0, 1, 2, 3, 4)");
                t.HasCheckConstraint("CK_Orders_Amounts", "[Subtotal] >= 0 AND [TotalQuantity] > 0");
                t.HasCheckConstraint("CK_Orders_Cancelled", "[Status] = 0 OR [CancelledAt] IS NOT NULL");
            });
        });

        b.Entity<OrderItem>(e =>
        {
            e.Property(x => x.ItemName).HasMaxLength(150).IsRequired();
            e.Property(x => x.UnitPrice).HasPrecision(10, 2);
            e.HasOne(x => x.Order).WithMany(x => x.Items).HasForeignKey(x => x.OrderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.MenuItem).WithMany().HasForeignKey(x => x.MenuItemId).OnDelete(DeleteBehavior.Restrict);
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_OrderItems_Quantity", "[Quantity] BETWEEN 1 AND 100");
                t.HasCheckConstraint("CK_OrderItems_LineTotal", "[UnitPrice] >= 0 AND [LineTotal] = [UnitPrice] * [Quantity]");
            });
        });

        b.Entity<RestaurantSettings>(e =>
        {
            e.Property(x => x.Id).ValueGeneratedNever();
            e.Property(x => x.Name).HasMaxLength(150).IsRequired();
            e.Property(x => x.Tagline).HasMaxLength(200);
            e.Property(x => x.LogoUrl).HasMaxLength(500);
            e.Property(x => x.Address).HasMaxLength(500);
            e.Property(x => x.Phone).HasMaxLength(50);
            e.Property(x => x.Email).HasMaxLength(150);
            e.Property(x => x.CurrencySymbol).HasMaxLength(5).IsRequired();
            e.Property(x => x.TaxPercent).HasPrecision(5, 2);
            e.Property(x => x.TaxLabel).HasMaxLength(30).IsRequired();
            e.Property(x => x.TaxRegistrationNumber).HasMaxLength(50);
            e.Property(x => x.ReceiptFooter).HasMaxLength(300);
            e.Property(x => x.ThemeKey).HasMaxLength(40).IsRequired();
            e.ToTable(t =>
            {
                t.HasCheckConstraint("CK_RestaurantSettings_Singleton", "[Id] = 1");
                t.HasCheckConstraint("CK_RestaurantSettings_TaxPercent", "[TaxPercent] BETWEEN 0 AND 100");
            });
        });

        b.Entity<StaffUser>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.AccessToken).HasMaxLength(32).IsUnicode(false).UseCollation("Latin1_General_100_BIN2").IsRequired();
            e.HasIndex(x => x.AccessToken).IsUnique();
            e.ToTable(t => t.HasCheckConstraint("CK_StaffUsers_Role", "[Role] IN (1, 2, 3)"));
        });
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        StampTimestamps();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        StampTimestamps();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    private void StampTimestamps()
    {
        var now = DateTime.UtcNow;
        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State is not (EntityState.Added or EntityState.Modified)) continue;

            switch (entry.Entity)
            {
                case BaseEntity be:
                    if (entry.State == EntityState.Added) be.CreatedAt = now;
                    be.UpdatedAt = now;
                    break;
                case RestaurantSettings rs:
                    if (entry.State == EntityState.Added) rs.CreatedAt = now;
                    rs.UpdatedAt = now;
                    break;
            }

            if (entry.Entity is ISoftDeletable sd && sd.IsDeleted && sd.DeletedAt is null)
                sd.DeletedAt = now;
        }
    }

}

public sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
    v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(),
    v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
