using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Cashier workflow: active bills, finalization (locks the bill), payment and new table sessions.</summary>
public interface IBillingService
{
    Task<IReadOnlyList<ActiveBillDto>> GetActiveAsync(CancellationToken ct = default);
    /// <summary>The cashier's day: every bill still in progress, plus the bills closed today (restaurant time).</summary>
    Task<IReadOnlyList<ActiveBillDto>> GetTodayAsync(CancellationToken ct = default);

    Task<BillDto> GetAsync(int id, CancellationToken ct = default);
    Task<ReceiptDto> GetReceiptAsync(int id, CancellationToken ct = default);

    /// <summary>Calculates, numbers, locks and saves the bill in one transaction under the table lock.</summary>
    Task<BillDto> FinalizeAsync(int id, FinalizeBillRequest req, CancellationToken ct = default);

    Task<BillDto> MarkPaidAsync(int id, PaymentMethod method, CancellationToken ct = default);

    /// <summary>Opens a new session for the table by closing its finalized bill.</summary>
    Task<BillDto> CloseAsync(int id, CloseBillRequest req, CancellationToken ct = default);

    /// <summary>Voids an open bill whose orders were all cancelled.</summary>
    Task<BillDto> VoidAsync(int id, CancellationToken ct = default);

    Task<PagedResult<BillHistoryDto>> HistoryAsync(BillHistoryQuery q, CancellationToken ct = default);

    /// <summary>Finalized and closed bills in a local-date range (by finalization time); shared with reports.</summary>
    IQueryable<Bill> FinalizedBillsQuery(DateOnly? from, DateOnly? to, int? tableId);
}
