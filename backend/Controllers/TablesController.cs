using Microsoft.AspNetCore.Mvc;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers;

/// <summary>
/// The table behind a QR code. The token in the code is the only way to reach a table: there is no public list
/// of tables, and table ids are never accepted from customers.
/// </summary>
[ApiController]
[Route("api/tables")]
[Produces("application/json")]
public class TablesController(ITableService tables, IOrderService orders) : ControllerBase
{
    /// <response code="404">Unknown, regenerated or deleted QR code (code: table_not_found).</response>
    [HttpGet("{token}")]
    public Task<PublicTableDto> Get(string token, CancellationToken ct) => tables.GetPublicAsync(token, ct);

    /// <summary>Every order on the table's current bill with its kitchen progress (the customer's "My orders").</summary>
    [HttpGet("{token}/orders")]
    public Task<TableOrdersDto> Orders(string token, CancellationToken ct) => orders.GetTableOrdersAsync(token, ct);
}
