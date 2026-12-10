using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>The cashier, kitchen and waiter screens. Each opens with its own sign-in link: {frontend}/{token}.</summary>
[Route("api/admin/staff")]
public class StaffController(IStaffService staff) : AdminControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<StaffUserDto>> List(CancellationToken ct) => staff.ListAsync(ct);

    /// <summary>Sets the sign-in token of the cashier, kitchen or waiter screen (one account per role).</summary>
    /// <response code="409">The token is already used by the admin or another screen (code: duplicate_token).</response>
    [HttpPut("roles/{role}")]
    public Task<StaffUserDto> SetRoleToken(StaffRole role, RoleTokenRequest request, CancellationToken ct) =>
        staff.SetRoleTokenAsync(role, request.Token, ct);

    /// <summary>Removes a screen's access; its link and sessions stop working.</summary>
    [HttpDelete("roles/{role}")]
    public async Task<IActionResult> ClearRole(StaffRole role, CancellationToken ct)
    {
        await staff.ClearRoleAsync(role, ct);
        return NoContent();
    }
}
