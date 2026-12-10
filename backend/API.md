# Restro Menu API reference

Base URL during development: `http://localhost:5080`. The frontend reaches the same endpoints through its own origin
(`http://localhost:3000/api/...`), which proxies to the API.

Interactive documentation (Development environment): **`/scalar`**; OpenAPI document: **`/openapi/v1.json`**.

## Conventions

- JSON in and out, camelCase property names. Enums are strings (`"Veg"`, `"Finalized"`, `"Upi"` …).
- Timestamps are UTC ISO-8601 (`2026-12-07T12:50:31Z`); report dates are calendar dates (`2026-12-07`) in the
  restaurant's time zone.
- Money is a number with at most 2 decimals.
- Errors are [RFC 9457 problem details](https://www.rfc-editor.org/rfc/rfc9457) with a human-readable `detail` and a
  machine-readable `code`:

  ```json
  { "status": 409, "title": "Conflict", "detail": "The bill for Table 5 has already been finalized, so new orders cannot be added. Please contact the restaurant staff.", "code": "bill_finalized" }
  ```

  Validation errors (`400`, `code: "validation_failed"`) also carry `errors: { field: [messages] }`.

## Authentication

Staff endpoints (`/api/admin/*`) require the `rm_admin` cookie (HttpOnly, SameSite=Strict) obtained from
`POST /api/admin/auth/login`. Without it they return `401`; with the wrong role, `403`. Public endpoints need no
authentication.

Everyone signs in with a token: the admin with `Admin:Token` from configuration (8–128 letters, digits, `-` or `_`),
staff with the 32-character token the admin generated for them. The browser link is `{frontend}/{token}`. The cookie
records the role, and it stops working when the token is regenerated, the user is deactivated or deleted, or the role
changes.

| Role | May use |
|---|---|
| `Admin` | Everything. |
| `Cashier` | Bills, orders (`/api/admin/bills/*`, `/api/admin/orders/*`), `GET /api/admin/settings`. |
| `Kitchen` | `/api/admin/kitchen/*`, `GET /api/admin/settings`. |
| `Waiter` | `/api/admin/waiter/*`, `GET /api/admin/settings`. |

| Method | Path | Body | Result |
|---|---|---|---|
| POST | `/api/admin/auth/login` | `{ "token": "<admin or staff token>" }` | `200 { role }` + cookie · `401` wrong token · `429` too many attempts (10/min per IP) |
| POST | `/api/admin/auth/logout` | — | `204`, cookie cleared |
| GET | `/api/admin/auth/me` | — | `{ authenticated, role, name, restaurantName, setupCompleted }` or `401` |
| POST | `/api/admin/auth/regenerate-token` | — | Admin only. `{ token, adminUrl }`. Old token and all other admin sessions stop working; the caller stays signed in. `409 token_from_environment` when the token comes from the `Admin__Token` variable. |

## Public endpoints (customer menu)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/menu` | Restaurant info (name, logo, currency, tax %, active theme) and active categories in display order, each with its items **sorted by ascending price**. Categories without items are left out; unavailable items are included with `isAvailable: false`. `409 menu_not_ready` until the admin has completed setup. |
| GET | `/api/tables/{token}` | The table behind a QR code: `{ tableNumber, name, isActive }`. `404 table_not_found` for an unknown, regenerated or deleted code. There is no public list of tables. |
| GET | `/api/tables/{token}/orders` | The table's **My orders**: every order on its current bill with kitchen progress: `{ tableNumber, tableName, billStatus, paymentStatus, billNumber, subtotal, grandTotal, orders: [{ orderReference, status, kitchenStatus, placedAt, subtotal, totalQuantity, note, items }] }`. Empty once staff open a new session for the table. |
| POST | `/api/orders` | Place an order (see below). `201` with the confirmation. Rate limited per IP. |
| GET | `/api/health` | `{ status: "ok", time }`. |

Each table's token is 32 random letters and digits, stored in the database and encoded in its QR code as
`{frontend}/t/{token}`. Tokens are compared exactly (case-sensitive). Regenerating one makes the old printed code stop
working.

### Place an order

```http
POST /api/orders
{
  "tableToken": "q8Xf2LbT0cN5wR7yZp1KmV3sD9hJ4uAe", // from the table's QR code
  "items": [ { "menuItemId": 12, "quantity": 2 }, { "menuItemId": 31, "quantity": 1 } ],
  "note": "less spicy",                                   // optional, max 300 chars
  "clientRequestId": "4c0f3a7e-3f1b-4f7b-9d61-0c7f2f3f9a10" // optional; a retry with the same id returns the same order
}
```

Response `201`:

```json
{
  "orderReference": "OR-7KQ2MX", "placedAt": "2026-12-07T12:50:31Z", "tableNumber": 5, "tableName": null,
  "subtotal": 450.00, "totalQuantity": 3,
  "items": [ { "menuItemId": 12, "itemName": "Paneer Tikka", "dietType": "Veg", "unitPrice": 220.00, "quantity": 2, "lineTotal": 440.00 } ],
  "ordersOnBill": 2, "billRunningTotal": 870.00, "note": "less spicy"
}
```

The order is added to the table's single active bill (a bill is opened automatically for the first order) and goes to
the kitchen with `kitchenStatus: "New"`. Item names and prices are copied into the order, so later price changes
never alter it.

| Error | When |
|---|---|
| `400 validation_failed` | No items, quantity outside 1–100, note too long. |
| `404 table_not_found` | Unknown, regenerated or deleted QR code. |
| `409 table_inactive` | Table is switched off. |
| `409 items_unavailable` | One or more dishes are unavailable or removed; `details` lists their ids. |
| `409 bill_finalized` | The table's bill has been finalized: the customer is asked to contact staff. |
| `503 table_busy` | The table was locked by another operation for more than 15 s (retry). |
| `429 rate_limited` | Too many orders from one address. |

## Admin endpoints

All require a signed-in session with a role allowed above.

### First-run setup (Admin)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/setup` | `{ completed, tableCount }`. Setup counts as complete once any table exists. |
| POST | `/api/admin/setup` | `{ restaurantName, tableCount (1–200), currencySymbol, taxPercent }`. Saves the basics and creates tables 1..N, each with its own QR token, in one transaction. Opens the customer menu. `409 setup_already_completed` afterwards. |

### Staff (Admin)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/staff` | `[{ id, name, role, isActive, accessToken, lastLoginAt, createdAt }]`. |
| PUT | `/api/admin/staff/roles/{role}` | `{ token }` (8–32 letters, digits, `-`, `_`). Sets the one sign-in token of the `Cashier`, `Kitchen` or `Waiter` screen, creating its account if needed; Sessions on the old token end. `409 duplicate_token` when the admin or another screen uses it. |
| DELETE | `/api/admin/staff/roles/{role}` | `204`. Removes that screen's access. |

### Kitchen (Admin, Kitchen) and Waiter (Admin, Waiter)

Every order moves **New → Preparing → Ready → Taken → Served**: the kitchen accepts it, then marks it ready; a waiter
takes it, then marks it served. The cashier cannot finalize a bill while any of its orders is still New or Preparing.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/kitchen/orders` | Orders that are New or Preparing, oldest first: `[{ id, orderReference, tableNumber, tableName, kitchenStatus, placedAt, readyAt, note, totalQuantity, items: [{ itemName, dietType, quantity }] }]`. |
| POST | `/api/admin/kitchen/orders/{id}/accept` | New → Preparing. Repeating it is harmless. `409 order_cancelled`. |
| POST | `/api/admin/kitchen/orders/{id}/ready` | Preparing → Ready, which puts it on the waiter screen. Repeating it is harmless. `409 order_not_accepted`, `409 order_cancelled`. |
| POST | `/api/admin/kitchen/orders/{id}/undo-ready` | Back to Preparing, for an accidental tap. `409 order_taken`, `409 order_served`, `409 bill_not_open`. |
| GET | `/api/admin/waiter/orders` | Orders that are Ready or Taken, longest waiting first (same shape). |
| POST | `/api/admin/waiter/orders/{id}/take` | Ready → Taken: a waiter is carrying it to the table. Repeating it is harmless. `409 order_not_ready`, `409 order_cancelled`. |
| POST | `/api/admin/waiter/orders/{id}/served` | Taken → Served. `409 order_not_taken`, `409 order_not_ready`, `409 order_cancelled`. |

### Dashboard and settings

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/dashboard` | Today's sales, bills and orders; active tables; pending (unpaid) bills; menu counts; last 7 days; top items (30 days); recent orders. |
| GET | `/api/admin/settings` | Restaurant settings and available theme keys. |
| PUT | `/api/admin/settings` | `{ name, tagline?, logoUrl?, address?, phone?, email?, currencySymbol, taxPercent (0–100), taxLabel, taxRegistrationNumber?, receiptFooter?, themeKey }` |
| PUT | `/api/admin/settings/theme` | `{ themeKey }`, one of `modern-minimal`, `premium-dark`, `classic-restaurant`, `royal-heritage`, `coastal-breeze`, `rustic-cafe`, `plain-paper`, `chalkboard`, `ocean-block`, `sunny-poster`. Applies to the customer menu immediately. |
| POST | `/api/admin/uploads` | `multipart/form-data` with field `file` (JPEG/PNG/GIF/WebP, max 5 MB) → `201 { url: "/uploads/<name>" }`. |

### Categories

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/categories` | All categories with item counts. |
| GET | `/api/admin/categories/{id}` | |
| POST | `/api/admin/categories` | `{ name, description?, imageUrl?, icon?, displayOrder?, isActive }` → `201`. `409 duplicate_name`. |
| PUT | `/api/admin/categories/{id}` | Same body. |
| PATCH | `/api/admin/categories/{id}/active` | `{ value: true\|false }` show or hide the menu page. |
| PUT | `/api/admin/categories/reorder` | `{ orderedIds: [3, 1, 2, …] }` sets the page order. |
| DELETE | `/api/admin/categories/{id}` | Soft delete (its dishes too). `204`. |

### Menu items

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/menu-items?categoryId=&search=` | |
| GET | `/api/admin/menu-items/{id}` | |
| POST | `/api/admin/menu-items` | `{ categoryId, name, description?, imageUrl?, price, dietType: "Veg"\|"NonVeg"\|"Egg"\|"NotApplicable", isAvailable }` → `201`. |
| PUT | `/api/admin/menu-items/{id}` | Same body. A new price applies to new orders only. |
| PATCH | `/api/admin/menu-items/{id}/availability` | `{ value: true\|false }`. |
| DELETE | `/api/admin/menu-items/{id}` | Soft delete; past orders keep their copy. `204`. |

### Tables

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/tables` | Each table with `status` (`Available`, `Occupied`, `BillPending`, `BillClosed`, `Inactive`), its QR `accessToken` and its active bill summary. |
| GET | `/api/admin/tables/{id}` | |
| POST | `/api/admin/tables` | `{ tableNumber, name?, seats?, isActive }` → `201` with a new QR token. `409 duplicate_table_number`. |
| POST | `/api/admin/tables/bulk` | `{ from, to, seats? }` creates a range of numbers, skipping existing ones. |
| PUT | `/api/admin/tables/layout` | Saves the floor plan: `{ tables: [{ id, x, y, rotated, seats? }] }`, positions in quarter-blocks from the top-left. Tables left out are taken off the floor. Each table then carries `layout: { x, y, rotated }` or `null`. |
| POST | `/api/admin/tables/{id}/regenerate-token` | New QR token for a lost or copied code; the old printed code stops working. |
| PUT | `/api/admin/tables/{id}` | Same body as create. The number cannot change while a bill is active (`409 table_has_active_bill`). |
| PATCH | `/api/admin/tables/{id}/active` | `{ value }`. Inactive tables refuse orders. |
| DELETE | `/api/admin/tables/{id}` | `204`; `409 table_has_active_bill` while a bill is open or finalized. |

### Orders

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/orders?from=&to=&tableId=&billId=&status=Placed\|Cancelled&search=&page=&pageSize=` | Paged; `search` matches order reference, bill number or table number. Each order carries `kitchenStatus`, `readyAt` and `servedAt`. |
| GET | `/api/admin/orders/{id}` | |
| POST | `/api/admin/orders/{id}/cancel` | Only while the bill is open. Cancelling the last order on a bill voids the bill automatically, so the table is available again. `409 order_cancelled`, `409 bill_not_open`. |

### Bills (cashier)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/bills/active` | Open and finalized bills (occupied tables and bills awaiting a new session), each with `preparingCount`: orders the kitchen has not marked ready yet. |
| GET | `/api/admin/bills/today` | The cashier's list (same shape): open and finalized bills, plus the bills closed today (restaurant time), latest first. Closed bills drop off the next day; find them in history. |
| GET | `/api/admin/bills/history?from=&to=&tableId=&search=&page=&pageSize=` | Finalized and closed bills. |
| GET | `/api/admin/bills/{id}` | Bill with combined `lines`, every order (history preserved), totals and `version`. While open, totals are an estimate at the current tax rate (`isEstimate: true`). |
| GET | `/api/admin/bills/{id}/receipt` | Restaurant details + bill, for printing. |
| POST | `/api/admin/bills/{id}/finalize` | See below. |
| POST | `/api/admin/bills/{id}/pay` | `{ paymentMethod: "Cash"\|"Card"\|"Upi"\|"Other" }` on a finalized bill. `409 bill_not_finalized`, `bill_already_paid`. |
| POST | `/api/admin/bills/{id}/close` | **Mark as paid** on a printed bill, or **Open new session**: `{ paymentMethod? }`. Requires a finalized bill that is paid, or a payment method in the request (`409 bill_unpaid`). |
| POST | `/api/admin/bills/{id}/void` | Voids an open bill whose orders were all cancelled (`409 bill_has_orders`). |

#### Finalize a bill

```http
POST /api/admin/bills/42/finalize
{
  "discountType": "Percent",       // "None" | "Percent" | "Amount"
  "discountValue": 10,             // percent (0–100) or amount (≤ subtotal), max 2 decimals
  "paymentMethod": "Upi",          // optional: also record payment now
  "closeSession": true,            // optional "Mark as paid": also close the bill so the table is free (needs paymentMethod)
  "expectedVersion": "AAAAAAAAB9E=" // the bill `version` the cashier reviewed
}
```

The bill is calculated (subtotal − discount, then tax), given a bill number (`INV-001001`, …), locked and saved in
one transaction while holding the table's lock. Returns the finalized `BillDto`. The frontend opens the print dialog
only after this succeeds.

| Error | When |
|---|---|
| `409 bill_changed` | An order arrived after the cashier loaded the bill; reload and review. |
| `409 bill_not_open` | Already finalized, closed or voided. |
| `409 bill_empty` | No placed orders (void the bill instead). |
| `409 orders_not_ready` | The kitchen has not marked every order ready yet. Checked under the same table lock as the kitchen's tick. |
| `400 invalid_request` | Discount above 100 % or above the subtotal, or more than 2 decimals. |

### Reports

| Method | Path | Notes |
|---|---|---|
| GET | `/api/admin/reports/daily?from=&to=` | One row per day: bills, orders, subtotal, discount, tax, total; plus totals and average bill. Default: last 30 days. |
| GET | `/api/admin/reports/monthly?year=` | Twelve monthly rows for the year. |
| GET | `/api/admin/reports/top-items?from=&to=&limit=` | Most ordered dishes by quantity, with revenue (cancelled orders excluded). |
| GET | `/api/admin/reports/tables?from=&to=&tableId=` | Billing per table and the matching bills. |

Sales count a bill on the day it was finalized. Ranges are limited to 400 days.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `validation_failed` | 400 | Request body failed validation; see `errors`. |
| `invalid_request` / `bad_request` | 400 | A business rule rejected the input. |
| `not_found` | 404 | The resource does not exist. |
| `table_not_found` | 404 | The QR code is unknown, was regenerated, or its table was deleted. |
| `menu_not_ready` | 409 | The admin has not completed first-run setup yet. |
| `setup_already_completed` | 409 | Setup can only run once; manage tables from the Tables page. |
| `duplicate_name`, `duplicate_table_number`, `duplicate` | 409 | A unique value is already used. |
| `table_inactive`, `items_unavailable` | 409 | The order cannot be accepted as sent. |
| `bill_finalized` | 409 | The table's bill is locked; staff must open a new session. |
| `bill_changed` | 409 | The bill changed since it was loaded. |
| `orders_not_ready` | 409 | The bill cannot be finalized while the kitchen is still preparing an order. |
| `bill_not_open`, `bill_not_finalized`, `bill_empty`, `bill_unpaid`, `bill_already_paid`, `bill_voided`, `bill_has_orders` | 409 | The bill is not in the right state for that action. |
| `order_cancelled` | 409 | The order was already cancelled. |
| `order_not_accepted`, `order_not_ready`, `order_not_taken`, `order_taken`, `order_served` | 409 | The order is not at the right kitchen step for that action. |
| `table_has_active_bill` | 409 | The table has an open or finalized bill. |
| `token_from_environment` | 409 | The admin token is set by an environment variable. |
| `concurrency_conflict`, `constraint_violation` | 409 | The data changed or a database rule was hit; reload and retry. |
| `rate_limited` | 429 | Too many requests from this address; wait a minute. |
| `table_busy` | 503 | The table is locked by another operation; retry. |
| `server_error` | 500 | Unexpected error (details are logged, not returned). |
