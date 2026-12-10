using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>Billing: used by the admin and by cashiers.</summary>
[Route("api/admin/bills")]
[Authorize(Roles = StaffRoles.AdminOrCashier)]
public class BillsController(IBillingService billing) : StaffControllerBase
{
    /// <summary>All active bills (open = occupied tables, finalized = pending payment / awaiting new session).</summary>
    [HttpGet("active")]
    public Task<IReadOnlyList<ActiveBillDto>> Active(CancellationToken ct) => billing.GetActiveAsync(ct);

    /// <summary>The cashier's list: active bills plus the bills closed today. Yesterday's closed bills drop off by themselves.</summary>
    [HttpGet("today")]
    public Task<IReadOnlyList<ActiveBillDto>> Today(CancellationToken ct) => billing.GetTodayAsync(ct);

    [HttpGet("history")]
    public Task<PagedResult<BillHistoryDto>> History([FromQuery] BillHistoryQuery query, CancellationToken ct) => billing.HistoryAsync(query, ct);

    /// <summary>Bill with every order (history preserved) and combined item lines.</summary>
    [HttpGet("{id:int}")]
    public Task<BillDto> Get(int id, CancellationToken ct) => billing.GetAsync(id, ct);

    [HttpGet("{id:int}/receipt")]
    public Task<ReceiptDto> Receipt(int id, CancellationToken ct) => billing.GetReceiptAsync(id, ct);

    /// <summary>Finalize (lock) the bill. Persisted before printing; afterwards customers cannot add orders.</summary>
    /// <response code="409">Already finalized, empty, changed since the cashier reviewed it, or the kitchen hasn't marked every order ready.</response>
    [HttpPost("{id:int}/finalize")]
    public Task<BillDto> Finalize(int id, FinalizeBillRequest request, CancellationToken ct) => billing.FinalizeAsync(id, request, ct);

    [HttpPost("{id:int}/pay")]
    public Task<BillDto> MarkPaid(int id, MarkPaidRequest request, CancellationToken ct) => billing.MarkPaidAsync(id, request.PaymentMethod!.Value, ct);

    /// <summary>Open a new session for the table: closes the finalized bill so the table becomes available again.</summary>
    [HttpPost("{id:int}/close")]
    public Task<BillDto> Close(int id, CloseBillRequest request, CancellationToken ct) => billing.CloseAsync(id, request, ct);

    /// <summary>Void an open bill whose orders were all cancelled.</summary>
    [HttpPost("{id:int}/void")]
    public Task<BillDto> Void(int id, CancellationToken ct) => billing.VoidAsync(id, ct);
}
