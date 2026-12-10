using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers.Admin;

/// <summary>
/// Exchanges a sign-in link token (the admin's or a staff member's) for an HttpOnly, SameSite=Strict session cookie.
/// The frontend's /{token} route calls <c>login</c> server-side and then redirects to the role's own clean URL
/// (/admin, /cashier, /kitchen or /waiter), so the token never stays in the address bar.
/// </summary>
[ApiController]
[Route("api/admin/auth")]
[Produces("application/json")]
public class AdminAuthController(
    IAdminTokenService tokens, IStaffService staff, ISettingsService settings, ISetupService setup,
    ILogger<AdminAuthController> logger) : ControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("admin-login")]
    [ProducesResponseType<LoginResultDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Login(AdminLoginRequest request, CancellationToken ct)
    {
        if (tokens.Validate(request.Token))
        {
            await SignInAsync(StaffRoles.Admin, "Admin", tokens.CurrentFingerprint, staffId: null);
            return Ok(new LoginResultDto(StaffRoles.Admin));
        }

        if (await staff.SignInAsync(request.Token, ct) is { } user)
        {
            var role = user.Role.ToString();
            await SignInAsync(role, user.Name, AccessTokens.Fingerprint(user.AccessToken), user.Id);
            logger.LogInformation("{Role} {Name} signed in", role, user.Name);
            return Ok(new LoginResultDto(role));
        }

        logger.LogWarning("Rejected sign-in attempt from {Ip}", HttpContext.Connection.RemoteIpAddress);
        await Task.Delay(RandomNumberGenerator.GetInt32(150, 400), ct);
        return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Unauthorized", detail: "Invalid sign-in link.");
    }

    [HttpPost("logout")]
    [AllowAnonymous]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(AdminAuth.Scheme);
        return NoContent();
    }

    /// <summary>Who is signed in, so each screen can check it is being used by the right role.</summary>
    [HttpGet("me")]
    [Authorize(AuthenticationSchemes = AdminAuth.Scheme)]
    public async Task<SessionDto> Me(CancellationToken ct) => new(
        true,
        User.FindFirstValue(ClaimTypes.Role) ?? "",
        User.FindFirstValue(ClaimTypes.Name) ?? "",
        (await settings.GetEntityAsync(ct)).Name,
        await setup.IsCompletedAsync(ct));

    /// <summary>Creates a new random admin token (saved to appsettings.json). The old link and all admin sessions stop working.</summary>
    [HttpPost("regenerate-token")]
    [Authorize(AuthenticationSchemes = AdminAuth.Scheme, Roles = StaffRoles.Admin)]
    public async Task<RegeneratedTokenDto> Regenerate()
    {
        var token = tokens.Regenerate();
        // Keep the current admin signed in with the new fingerprint.
        await SignInAsync(StaffRoles.Admin, "Admin", tokens.CurrentFingerprint, staffId: null);
        return new RegeneratedTokenDto(token, $"{tokens.FrontendUrl}/{token}");
    }

    private Task SignInAsync(string role, string name, string fingerprint, int? staffId)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.Name, name),
            new(ClaimTypes.Role, role),
            new(AdminAuth.FingerprintClaim, fingerprint)
        };
        if (staffId is int id) claims.Add(new Claim(AdminAuth.StaffIdClaim, id.ToString()));

        return HttpContext.SignInAsync(AdminAuth.Scheme, new ClaimsPrincipal(new ClaimsIdentity(claims, AdminAuth.Scheme)),
            new AuthenticationProperties { IsPersistent = true, AllowRefresh = true });
    }
}
