namespace RestroMenu.Models;

/// <summary>Food type indicator printed next to a menu item.</summary>
public enum DietType
{
    NotApplicable = 0,
    Veg = 1,
    NonVeg = 2,
    Egg = 3
}

/// <summary>
/// Lifecycle of a table bill.
/// Open      → receives customer orders.
/// Finalized → locked by the cashier; no more orders (shown as "Bill Pending" until paid, then "Bill Closed").
/// Closed    → staff explicitly opened a new session; the table is available again.
/// Voided    → an open bill that had no valid orders and was discarded by staff.
/// Only Open and Finalized bills are "active" (enforced by a filtered unique index: one per table).
/// </summary>
public enum BillStatus
{
    Open = 0,
    Finalized = 1,
    Closed = 2,
    Voided = 3
}

public enum PaymentStatus
{
    Unpaid = 0,
    Paid = 1
}

public enum PaymentMethod
{
    Cash = 1,
    Card = 2,
    Upi = 3,
    Other = 4
}

public enum OrderStatus
{
    Placed = 0,
    Cancelled = 1
}

/// <summary>
/// Progress of a placed order: New → Preparing (the kitchen accepts it) → Ready (the kitchen finishes it, which calls
/// the waiter) → Taken (a waiter is carrying it to the table) → Served (the waiter confirms).
/// A bill cannot be finalized (printed) while any of its orders is still New or Preparing.
/// </summary>
public enum KitchenStatus
{
    New = 0,
    Preparing = 1,
    Ready = 2,
    Taken = 3,
    Served = 4
}

/// <summary>Staff accounts the admin creates. Each signs in with its own link; the admin uses the admin link.</summary>
public enum StaffRole
{
    Cashier = 1,
    Kitchen = 2,
    Waiter = 3
}

/// <summary>Computed (not stored) status shown on the admin table layout.</summary>
public enum TableStatus
{
    Available = 0,
    Occupied = 1,
    BillPending = 2,
    BillClosed = 3,
    Inactive = 4
}
