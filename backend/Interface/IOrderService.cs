using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Customer orders. Every order joins its table's single active bill.</summary>
public interface IOrderService
{
    /// <summary>Places an order (idempotent per ClientRequestId); refused once the table's bill is finalized.</summary>
    Task<OrderConfirmationDto> PlaceOrderAsync(PlaceOrderRequest req, CancellationToken ct = default);

    /// <summary>All orders on the current bill of the table this QR code token belongs to.</summary>
    Task<TableOrdersDto> GetTableOrdersAsync(string tableToken, CancellationToken ct = default);

    Task<PagedResult<OrderDto>> ListAsync(OrderQuery q, CancellationToken ct = default);
    Task<OrderDto> GetAsync(int id, CancellationToken ct = default);

    /// <summary>Cancels an order while its bill is still open.</summary>
    Task<OrderDto> CancelAsync(int id, CancellationToken ct = default);
}
