using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using RestroMenu.Helpers;

namespace RestroMenu.DataContext;

/// <summary>
/// Serializes every operation that changes a table's active bill (placing an order, finalizing, cancelling,
/// closing) using a SQL Server application lock scoped to the current transaction.
/// Because "place order" and "finalize bill" take the same exclusive lock, an order can never be attached
/// to a bill while it is being finalized: whichever transaction commits first wins and the other sees the result.
/// </summary>
public static class TableLock
{
    public static async Task AcquireAsync(AppDbContext db, int tableId, CancellationToken ct)
    {
        if (db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("TableLock requires an active transaction.");

        var result = new SqlParameter("@result", SqlDbType.Int) { Direction = ParameterDirection.Output };
        var resource = new SqlParameter("@resource", SqlDbType.NVarChar, 255) { Value = $"restro:table:{tableId}" };

        await db.Database.ExecuteSqlRawAsync(
            "EXEC @result = sp_getapplock @Resource = @resource, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 15000;",
            [result, resource], ct);

        if (result.Value is not int code || code < 0)
            throw new AppException(503, "This table is busy right now. Please try again in a moment.", "table_busy");
    }
}
