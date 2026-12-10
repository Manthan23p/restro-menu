using System.Data;
using Microsoft.EntityFrameworkCore;
using RestroMenu.DataContext;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Models;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Services;

public sealed class KitchenService(AppDbContext db, RestaurantClock clock) : IKitchenService
{
    public async Task<IReadOnlyList<KitchenOrderDto>> GetPreparingAsync(CancellationToken ct = default) =>
        await Project(Queue(KitchenStatus.New, KitchenStatus.Preparing).OrderBy(o => o.PlacedAt).ThenBy(o => o.Id)).ToListAsync(ct);

    public async Task<IReadOnlyList<KitchenOrderDto>> GetReadyAsync(CancellationToken ct = default) =>
        await Project(Queue(KitchenStatus.Ready, KitchenStatus.Taken).OrderBy(o => o.ReadyAt).ThenBy(o => o.Id)).ToListAsync(ct);

    public Task<KitchenOrderDto> AcceptAsync(int orderId, CancellationToken ct = default) => ChangeAsync(orderId, (order, _) =>
    {
        if (order.KitchenStatus != KitchenStatus.New) return; // already accepted (e.g. a second screen tapped first)
        order.KitchenStatus = KitchenStatus.Preparing;
    }, ct);

    public Task<KitchenOrderDto> MarkReadyAsync(int orderId, CancellationToken ct = default) => ChangeAsync(orderId, (order, now) =>
    {
        if (order.KitchenStatus >= KitchenStatus.Ready) return; // already ready or further along
        if (order.KitchenStatus == KitchenStatus.New)
            throw AppException.Conflict("Accept this order before marking it ready.", "order_not_accepted");
        order.KitchenStatus = KitchenStatus.Ready;
        order.ReadyAt = now;
    }, ct);

    public Task<KitchenOrderDto> UndoReadyAsync(int orderId, CancellationToken ct = default) => ChangeAsync(orderId, (order, _) =>
    {
        if (order.KitchenStatus < KitchenStatus.Ready) return;
        if (order.KitchenStatus == KitchenStatus.Served)
            throw AppException.Conflict("This order has already been served.", "order_served");
        if (order.KitchenStatus == KitchenStatus.Taken)
            throw AppException.Conflict("A waiter has already taken this order.", "order_taken");
        // A finalized bill was printed on the promise that everything was ready; keep that true.
        if (order.Bill.Status != BillStatus.Open)
            throw AppException.Conflict("This table's bill has already been printed, so the order can't go back to the kitchen.", "bill_not_open");
        order.KitchenStatus = KitchenStatus.Preparing;
        order.ReadyAt = null;
    }, ct);

    public Task<KitchenOrderDto> TakeAsync(int orderId, CancellationToken ct = default) => ChangeAsync(orderId, (order, _) =>
    {
        if (order.KitchenStatus >= KitchenStatus.Taken) return; // already taken or served
        if (order.KitchenStatus < KitchenStatus.Ready)
            throw AppException.Conflict("The kitchen hasn't marked this order ready yet.", "order_not_ready");
        order.KitchenStatus = KitchenStatus.Taken;
    }, ct);

    public Task<KitchenOrderDto> MarkServedAsync(int orderId, CancellationToken ct = default) => ChangeAsync(orderId, (order, now) =>
    {
        if (order.KitchenStatus == KitchenStatus.Served) return;
        if (order.KitchenStatus < KitchenStatus.Ready)
            throw AppException.Conflict("The kitchen hasn't marked this order ready yet.", "order_not_ready");
        if (order.KitchenStatus == KitchenStatus.Ready)
            throw AppException.Conflict("Take this order before marking it served.", "order_not_taken");
        order.KitchenStatus = KitchenStatus.Served;
        order.ServedAt = now;
    }, ct);

    /// <summary>Placed orders on active bills only, so leftovers of closed or voided bills never clutter the screens.</summary>
    private IQueryable<Order> Queue(KitchenStatus first, KitchenStatus second) => db.Orders.AsNoTracking()
        .Where(o => o.Status == OrderStatus.Placed && (o.KitchenStatus == first || o.KitchenStatus == second)
                    && (o.Bill.Status == BillStatus.Open || o.Bill.Status == BillStatus.Finalized));

    private static IQueryable<KitchenOrderDto> Project(IQueryable<Order> query) => query.Select(o => new KitchenOrderDto(
        o.Id, o.OrderReference, o.Bill.TableNumber, o.Bill.Table.Name, o.KitchenStatus, o.PlacedAt, o.ReadyAt, o.Note, o.TotalQuantity,
        o.Items.OrderBy(i => i.Id).Select(i => new KitchenLineDto(i.ItemName, i.DietType, i.Quantity)).ToList()));

    /// <summary>
    /// Runs a progress change under the table lock, the same lock that ordering, cancelling and finalizing take, so the
    /// "every order is ready" check at finalization can't interleave with a change to one of the orders.
    /// </summary>
    private async Task<KitchenOrderDto> ChangeAsync(int orderId, Action<Order, DateTime> change, CancellationToken ct)
    {
        var tableId = await db.Orders.Where(o => o.Id == orderId).Select(o => (int?)o.Bill.RestaurantTableId).FirstOrDefaultAsync(ct)
            ?? throw AppException.NotFound("Order not found.");

        await using (var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct))
        {
            await TableLock.AcquireAsync(db, tableId, ct);
            var order = await db.Orders.Include(o => o.Bill).FirstAsync(o => o.Id == orderId, ct);
            if (order.Status == OrderStatus.Cancelled)
                throw AppException.Conflict("This order was cancelled by staff.", "order_cancelled");

            change(order, clock.UtcNow);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }

        return await Project(db.Orders.AsNoTracking().Where(o => o.Id == orderId)).FirstAsync(ct);
    }
}
