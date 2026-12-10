using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>The cashier, kitchen and waiter screens, each with its own sign-in token.</summary>
public interface IStaffService
{
    Task<IReadOnlyList<StaffUserDto>> ListAsync(CancellationToken ct = default);
    /// <summary>
    /// Sets the one sign-in token for a role's screen (the restaurant has one cashier, one kitchen and one waiter
    /// screen). Creates the role's account if needed. Changing the token ends the sessions that used the old one.
    /// </summary>
    Task<StaffUserDto> SetRoleTokenAsync(StaffRole role, string token, CancellationToken ct = default);

    /// <summary>Removes a role's access: its link stops working and its sessions end.</summary>
    Task ClearRoleAsync(StaffRole role, CancellationToken ct = default);

    /// <summary>The active user this sign-in token belongs to, or null. Records the sign-in time.</summary>
    Task<StaffUser?> SignInAsync(string token, CancellationToken ct = default);

    /// <summary>
    /// Checks a session on every request: the user still exists, is active, has the same role and the same token
    /// it signed in with.
    /// </summary>
    Task<bool> IsSessionValidAsync(int id, string role, string? fingerprint, CancellationToken ct = default);
}
