using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers;

/// <summary>Customer menu: restaurant profile, theme and all active categories with items (sorted by ascending price).</summary>
[ApiController]
[Route("api/menu")]
[Produces("application/json")]
public class MenuController(IMenuService menu) : ControllerBase
{
    [HttpGet]
    public Task<PublicMenuDto> Get(CancellationToken ct) => menu.GetMenuAsync(ct);
}
