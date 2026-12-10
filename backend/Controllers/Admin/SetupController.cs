using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>First-run setup. The customer menu stays closed until the admin completes it.</summary>
[Route("api/admin/setup")]
public class SetupController(ISetupService setup) : AdminControllerBase
{
    [HttpGet]
    public Task<SetupStatusDto> Status(CancellationToken ct) => setup.GetStatusAsync(ct);

    /// <summary>Saves the restaurant basics and creates tables 1..N, each with its own QR code token.</summary>
    /// <response code="409">Setup was already completed.</response>
    [HttpPost]
    public Task<SetupStatusDto> Complete(SetupRequest request, CancellationToken ct) => setup.CompleteAsync(request, ct);
}
