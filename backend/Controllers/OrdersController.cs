using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using RestroMenu.Interface;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Controllers;

/// <summary>Customer ordering.</summary>
[ApiController]
[Route("api/orders")]
[Produces("application/json")]
public class OrdersController(IOrderService orders) : ControllerBase
{
    /// <summary>
    /// Place an order for the table whose QR code was scanned (tableToken). It is added to the table's active bill
    /// (opened automatically if the table is free) and goes to the kitchen screen.
    /// </summary>
    /// <response code="201">Order placed.</response>
    /// <response code="404">The QR code is unknown, regenerated or deleted (table_not_found).</response>
    /// <response code="409">The table's bill is finalized, the table is inactive, or items became unavailable.</response>
    [HttpPost]
    [EnableRateLimiting("place-order")]
    [ProducesResponseType<OrderConfirmationDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OrderConfirmationDto>> Place(PlaceOrderRequest request, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await orders.PlaceOrderAsync(request, ct));
}
