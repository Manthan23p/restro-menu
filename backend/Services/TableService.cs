using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;
using RestroMenu.DataContext;
using RestroMenu.Models.Dtos;
using RestroMenu.Models;
using RestroMenu.Interface;

namespace RestroMenu.Services;

public sealed class TableService(AppDbContext db, ISettingsService settings) : ITableService
{
    public async Task<IReadOnlyList<TableDto>> ListAsync(CancellationToken ct = default)
    {
        var taxPercent = (await settings.GetEntityAsync(ct)).TaxPercent;

        var rows = await db.RestaurantTables.AsNoTracking()
            .Where(t => !t.IsDeleted)
            .OrderBy(t => t.TableNumber)
            .Select(t => new
            {
                Table = t,
                Bill = t.Bills
                    .Where(b => b.Status == BillStatus.Open || b.Status == BillStatus.Finalized)
                    .Select(b => new
                    {
                        b.Id, b.BillNumber, b.Status, b.PaymentStatus, b.OpenedAt, b.FinalizedAt,
                        b.Subtotal, b.GrandTotal,
                        LastOrderAt = b.Orders.Where(o => o.Status == OrderStatus.Placed).Max(o => (DateTime?)o.PlacedAt),
                        OrderCount = b.Orders.Count(o => o.Status == OrderStatus.Placed),
                        ItemCount = b.Orders.Where(o => o.Status == OrderStatus.Placed).Sum(o => (int?)o.TotalQuantity) ?? 0
                    })
                    .FirstOrDefault()
            })
            .ToListAsync(ct);

        return rows.Select(r =>
        {
            var bill = r.Bill is null
                ? null
                : new ActiveBillSummaryDto(r.Bill.Id, r.Bill.BillNumber, r.Bill.Status, r.Bill.PaymentStatus, r.Bill.OpenedAt,
                    r.Bill.FinalizedAt, r.Bill.LastOrderAt, r.Bill.OrderCount, r.Bill.ItemCount, r.Bill.Subtotal,
                    r.Bill.Status == BillStatus.Open ? BillingService.EstimateGrandTotal(r.Bill.Subtotal, taxPercent) : r.Bill.GrandTotal);
            return new TableDto(r.Table.Id, r.Table.TableNumber, r.Table.Name, r.Table.Seats, r.Table.IsActive,
                StatusOf(r.Table.IsActive, r.Bill?.Status, r.Bill?.PaymentStatus), r.Table.AccessToken, bill,
                r.Table.CreatedAt, r.Table.UpdatedAt,
                r.Table.LayoutX is { } x && r.Table.LayoutY is { } y ? new TableLayoutDto(x, y, r.Table.LayoutRotated) : null);
        }).ToList();
    }

    public async Task<TableDto> GetAsync(int id, CancellationToken ct = default) =>
        (await ListAsync(ct)).FirstOrDefault(t => t.Id == id) ?? throw AppException.NotFound("Table not found.");

    public async Task<IReadOnlyList<TableDto>> SaveFloorPlanAsync(SaveFloorPlanRequest req, CancellationToken ct = default)
    {
        if (req.Tables.Select(t => t.Id).Distinct().Count() != req.Tables.Count)
            throw AppException.BadRequest("A table is listed twice in the floor plan.");

        var placed = req.Tables.ToDictionary(t => t.Id);
        var tables = await db.RestaurantTables.Where(t => !t.IsDeleted).ToListAsync(ct);
        if (placed.Keys.Except(tables.Select(t => t.Id)).Any())
            throw AppException.NotFound("A table in the floor plan no longer exists. Reload and try again.");

        foreach (var table in tables)
        {
            if (placed.TryGetValue(table.Id, out var item))
            {
                (table.LayoutX, table.LayoutY, table.LayoutRotated) = (item.X, item.Y, item.Rotated);
                if (item.Seats is not null) table.Seats = item.Seats;
            }
            else
            {
                (table.LayoutX, table.LayoutY, table.LayoutRotated) = (null, null, false);
            }
        }
        await db.SaveChangesAsync(ct);
        return await ListAsync(ct);
    }

    public async Task<PublicTableDto> GetPublicAsync(string token, CancellationToken ct = default)
    {
        if (!AccessTokens.IsWellFormed(token)) throw TableNotFound();
        return await db.RestaurantTables.AsNoTracking()
            .Where(t => t.AccessToken == token && !t.IsDeleted)
            .Select(t => new PublicTableDto(t.TableNumber, t.Name, t.IsActive))
            .FirstOrDefaultAsync(ct) ?? throw TableNotFound();
    }

    /// <summary>The customer-facing error for an unknown, retired or deleted QR code.</summary>
    public static AppException TableNotFound() =>
        new(404, "This QR code is not valid anymore. Please ask the restaurant staff for help.", "table_not_found");

    public static TableStatus StatusOf(bool isActive, BillStatus? billStatus, PaymentStatus? payment) => billStatus switch
    {
        BillStatus.Open => TableStatus.Occupied,
        BillStatus.Finalized when payment == PaymentStatus.Paid => TableStatus.BillClosed,
        BillStatus.Finalized => TableStatus.BillPending,
        _ => isActive ? TableStatus.Available : TableStatus.Inactive
    };

    public async Task<TableDto> CreateAsync(TableUpsertRequest req, CancellationToken ct = default)
    {
        await EnsureUniqueNumberAsync(req.TableNumber, null, ct);
        var table = new RestaurantTable
        {
            TableNumber = req.TableNumber,
            Name = Clean(req.Name),
            Seats = req.Seats,
            IsActive = req.IsActive,
            AccessToken = AccessTokens.New()
        };
        db.RestaurantTables.Add(table);
        await db.SaveChangesAsync(ct);
        return await GetAsync(table.Id, ct);
    }

    public async Task<IReadOnlyList<TableDto>> BulkCreateAsync(BulkCreateTablesRequest req, CancellationToken ct = default)
    {
        if (req.To < req.From) throw AppException.BadRequest("'To' must be greater than or equal to 'From'.");
        if (req.To - req.From >= 200) throw AppException.BadRequest("You can create at most 200 tables at once.");

        var existing = await db.RestaurantTables.Where(t => !t.IsDeleted && t.TableNumber >= req.From && t.TableNumber <= req.To)
            .Select(t => t.TableNumber).ToListAsync(ct);
        for (var n = req.From; n <= req.To; n++)
        {
            if (existing.Contains(n)) continue;
            db.RestaurantTables.Add(new RestaurantTable { TableNumber = n, Seats = req.Seats, IsActive = true, AccessToken = AccessTokens.New() });
        }
        await db.SaveChangesAsync(ct);
        return await ListAsync(ct);
    }

    public async Task<TableDto> UpdateAsync(int id, TableUpsertRequest req, CancellationToken ct = default)
    {
        var table = await FindAsync(id, ct);
        if (table.TableNumber != req.TableNumber)
        {
            await EnsureUniqueNumberAsync(req.TableNumber, id, ct);
            if (await HasActiveBillAsync(id, ct))
                throw AppException.Conflict("The table number cannot be changed while the table has an active bill.", "table_has_active_bill");
        }

        table.TableNumber = req.TableNumber;
        table.Name = Clean(req.Name);
        table.Seats = req.Seats;
        table.IsActive = req.IsActive;
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<TableDto> SetActiveAsync(int id, bool active, CancellationToken ct = default)
    {
        var table = await FindAsync(id, ct);
        table.IsActive = active;
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<TableDto> RegenerateTokenAsync(int id, CancellationToken ct = default)
    {
        var table = await FindAsync(id, ct);
        table.AccessToken = AccessTokens.New();
        await db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    /// <summary>Soft delete, allowed only when the table has no active bill. Historical bills remain in reports.</summary>
    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        var table = await FindAsync(id, ct);
        if (await HasActiveBillAsync(id, ct))
            throw AppException.Conflict("This table has an active bill. Finalize and close it before deleting the table.", "table_has_active_bill");

        table.IsDeleted = true;
        table.IsActive = false;
        await db.SaveChangesAsync(ct);
    }

    private Task<bool> HasActiveBillAsync(int tableId, CancellationToken ct) =>
        db.Bills.AnyAsync(b => b.RestaurantTableId == tableId && (b.Status == BillStatus.Open || b.Status == BillStatus.Finalized), ct);

    private async Task<RestaurantTable> FindAsync(int id, CancellationToken ct) =>
        await db.RestaurantTables.FirstOrDefaultAsync(t => t.Id == id && !t.IsDeleted, ct)
        ?? throw AppException.NotFound("Table not found.");

    private async Task EnsureUniqueNumberAsync(int number, int? exceptId, CancellationToken ct)
    {
        if (await db.RestaurantTables.AnyAsync(t => !t.IsDeleted && t.TableNumber == number && t.Id != exceptId, ct))
            throw AppException.Conflict($"Table {number} already exists.", "duplicate_table_number");
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
