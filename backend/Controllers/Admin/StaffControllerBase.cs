using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using RestroMenu.Helpers;

namespace RestroMenu.Controllers.Admin;

/// <summary>
/// Back-office controllers that some staff roles may use. Every endpoint needs a session (admin or staff link);
/// each controller or action narrows the roles with [Authorize(Roles = ...)].
/// </summary>
[ApiController]
[Authorize(AuthenticationSchemes = AdminAuth.Scheme)]
[Produces("application/json")]
public abstract class StaffControllerBase : ControllerBase;
