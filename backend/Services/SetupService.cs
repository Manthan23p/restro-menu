using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using RestroMenu.DataContext;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Services;

public sealed class SetupService(AppDbContext db, ISettingsService settings, ILogger<SetupService> logger) : ISetupService
{
    public async Task<SetupStatusDto> GetStatusAsync(CancellationToken ct = default)
    {
        var tables = await db.RestaurantTables.CountAsync(t => !t.IsDeleted, ct);
        return new SetupStatusDto(tables > 0, tables);
    }

    public Task<bool> IsCompletedAsync(CancellationToken ct = default) =>
        db.RestaurantTables.AnyAsync(t => !t.IsDeleted, ct);

    public async Task<SetupStatusDto> CompleteAsync(SetupRequest req, CancellationToken ct = default)
    {
        if (!Money.HasAtMostTwoDecimals(req.TaxPercent)) throw AppException.BadRequest("Tax percentage can have at most 2 decimals.");
        if (await IsCompletedAsync(ct)) throw AlreadyCompleted();

        var s = await settings.GetEntityAsync(ct);
        s.Name = req.RestaurantName.Trim();
        s.CurrencySymbol = req.CurrencySymbol.Trim();
        s.TaxPercent = req.TaxPercent;

        for (var n = 1; n <= req.TableCount; n++)
            db.RestaurantTables.Add(new RestaurantTable { TableNumber = n, IsActive = true, AccessToken = AccessTokens.New() });

        // One SaveChanges = one transaction. If two admins finish setup at the same moment, the unique table-number
        // index rejects the second attempt as a whole, so tables are never created twice.
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException e) when (e.InnerException is SqlException { Number: 2601 or 2627 })
        {
            throw AlreadyCompleted();
        }

        logger.LogInformation("Setup completed: {Tables} tables created for {Restaurant}", req.TableCount, s.Name);
        return await GetStatusAsync(ct);
    }

    private static AppException AlreadyCompleted() =>
        AppException.Conflict("Setup is already complete. Manage tables from the Tables page.", "setup_already_completed");
}
