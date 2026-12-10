using Microsoft.EntityFrameworkCore;
using RestroMenu.DataContext;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Services;

public sealed class StaffService(AppDbContext db, RestaurantClock clock, IAdminTokenService adminToken) : IStaffService
{
    public async Task<IReadOnlyList<StaffUserDto>> ListAsync(CancellationToken ct = default) =>
        (await db.StaffUsers.AsNoTracking().OrderBy(s => s.Role).ThenBy(s => s.Name).ToListAsync(ct)).Select(ToDto).ToList();

    public async Task<StaffUserDto> SetRoleTokenAsync(StaffRole role, string token, CancellationToken ct = default)
    {
        ValidRole(role);
        token = token.Trim();
        if (!AccessTokens.IsValidStaffToken(token))
            throw AppException.BadRequest("The token must be 8 to 32 characters: letters, digits, '-' or '_' only.");
        if (adminToken.Validate(token))
            throw new AppException(409, "This token is already used for the admin panel. Choose a different one.", "duplicate_token");
        if (await db.StaffUsers.AnyAsync(s => s.Role != role && s.AccessToken == token, ct))
            throw new AppException(409, "This token is already used by another screen. Each one needs its own.", "duplicate_token");

        var users = await db.StaffUsers.Where(s => s.Role == role).OrderBy(s => s.Id).ToListAsync(ct);
        var user = users.FirstOrDefault();
        if (user is null)
        {
            user = new StaffUser { Name = role.ToString(), Role = role };
            db.StaffUsers.Add(user);
        }
        db.StaffUsers.RemoveRange(users.Skip(1)); // one account per role
        user.AccessToken = token;
        user.IsActive = true;
        await db.SaveChangesAsync(ct);
        return ToDto(user);
    }

    public async Task ClearRoleAsync(StaffRole role, CancellationToken ct = default)
    {
        ValidRole(role);
        db.StaffUsers.RemoveRange(await db.StaffUsers.Where(s => s.Role == role).ToListAsync(ct));
        await db.SaveChangesAsync(ct);
    }

    public async Task<StaffUser?> SignInAsync(string token, CancellationToken ct = default)
    {
        if (!AccessTokens.IsValidStaffToken(token)) return null;
        var user = await db.StaffUsers.FirstOrDefaultAsync(s => s.AccessToken == token && s.IsActive, ct);
        if (user is null) return null;

        user.LastLoginAt = clock.UtcNow;
        await db.SaveChangesAsync(ct);
        return user;
    }

    public async Task<bool> IsSessionValidAsync(int id, string role, string? fingerprint, CancellationToken ct = default)
    {
        if (fingerprint is null) return false;
        var user = await db.StaffUsers.AsNoTracking()
            .Where(s => s.Id == id && s.IsActive)
            .Select(s => new { s.Role, s.AccessToken })
            .FirstOrDefaultAsync(ct);
        return user is not null && user.Role.ToString() == role && AccessTokens.Fingerprint(user.AccessToken) == fingerprint;
    }

    private static StaffRole ValidRole(StaffRole role) =>
        Enum.IsDefined(role) ? role : throw AppException.BadRequest("Role must be Cashier, Kitchen or Waiter.");

    private static StaffUserDto ToDto(StaffUser s) =>
        new(s.Id, s.Name, s.Role, s.IsActive, s.AccessToken, s.LastLoginAt, s.CreatedAt);
}
