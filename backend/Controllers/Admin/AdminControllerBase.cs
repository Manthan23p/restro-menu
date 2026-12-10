using Microsoft.AspNetCore.Authorization;
using RestroMenu.Helpers;

namespace RestroMenu.Controllers.Admin;

/// <summary>Admin-only controllers: the session must come from the admin link, not a staff link.</summary>
[Authorize(Roles = StaffRoles.Admin)]
public abstract class AdminControllerBase : StaffControllerBase;
