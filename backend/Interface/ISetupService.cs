using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>First-run setup. The customer menu stays closed until it is done.</summary>
public interface ISetupService
{
    Task<SetupStatusDto> GetStatusAsync(CancellationToken ct = default);

    /// <summary>True once at least one table (and so one QR code) exists.</summary>
    Task<bool> IsCompletedAsync(CancellationToken ct = default);

    /// <summary>Saves the restaurant basics and creates tables 1..N, each with its own access token.</summary>
    Task<SetupStatusDto> CompleteAsync(SetupRequest req, CancellationToken ct = default);
}
