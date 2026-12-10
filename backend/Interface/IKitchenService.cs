using RestroMenu.Models.Dtos;

namespace RestroMenu.Interface;

/// <summary>Order progress after it is placed: the kitchen accepts it and marks it ready, then a waiter takes it and marks it served.</summary>
public interface IKitchenService
{
    /// <summary>Orders waiting to be accepted or being prepared, oldest first (the kitchen screen).</summary>
    Task<IReadOnlyList<KitchenOrderDto>> GetPreparingAsync(CancellationToken ct = default);

    /// <summary>Orders ready to be carried or on their way to the table, longest waiting first (the waiter screen).</summary>
    Task<IReadOnlyList<KitchenOrderDto>> GetReadyAsync(CancellationToken ct = default);

    /// <summary>The kitchen starts on a new order.</summary>
    Task<KitchenOrderDto> AcceptAsync(int orderId, CancellationToken ct = default);

    Task<KitchenOrderDto> MarkReadyAsync(int orderId, CancellationToken ct = default);

    /// <summary>Undoes an accidental "ready" while no waiter has taken the order and its bill is still open.</summary>
    Task<KitchenOrderDto> UndoReadyAsync(int orderId, CancellationToken ct = default);

    /// <summary>A waiter picks up a ready order to carry it to the table.</summary>
    Task<KitchenOrderDto> TakeAsync(int orderId, CancellationToken ct = default);

    Task<KitchenOrderDto> MarkServedAsync(int orderId, CancellationToken ct = default);
}
