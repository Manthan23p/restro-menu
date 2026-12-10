# Restro Menu — Backend (ASP.NET Core Web API)

REST API for a **single restaurant's** digital menu, table ordering and cashier billing. It is used by the Next.js app
in [`../frontend`](../frontend/README.md). There is no multi-tenancy: one deployment serves one restaurant.

- .NET 10, ASP.NET Core controllers, EF Core 10 (SQL Server / LocalDB)
- Database and tables are created automatically on startup (EF Core migrations); nothing to create by hand
- Every table has its own random 32-character QR token; a customer's phone only ever sees its own table's orders
- Admin, Cashier, Kitchen and Waiter sign in with a secret link token, exchanged for an HttpOnly cookie
- The cashier cannot print a bill until the kitchen has marked every order ready
- Full endpoint reference: [API.md](API.md) · interactive docs at `http://localhost:5080/scalar` (Development only)

---

## 1. Requirements

| Tool | Version | Check |
|---|---|---|
| .NET SDK | 10.0 or newer | `dotnet --version` |
| SQL Server LocalDB | any recent (installed with Visual Studio or SQL Server Express) | `sqllocaldb info` should list `MSSQLLocalDB` |

## 2. Run it

```powershell
cd backend
dotnet run
```

The API listens on **http://localhost:5080**. On the first start it:

1. creates the database `RestroMenuDb` on `(localdb)\MSSQLLocalDB` and applies all migrations;
2. seeds a sample menu (7 categories, 41 dishes) when the database has no categories yet (turn off with
   `Seed:SampleData = false`). No tables are created: the admin does that in setup;
3. generates the admin token if none is configured, saves it to `appsettings.json` and logs the admin link.

Then start the frontend (see [`../frontend/README.md`](../frontend/README.md)) and open the admin link
(http://localhost:3000/manthan-patel with the default token).

### First-run setup

Until setup is done, the customer menu answers `409 menu_not_ready` and shows "The menu is not open yet". The first
time the admin opens the panel, a setup screen asks for the restaurant name, **number of tables**, currency and tax.
Saving it creates tables 1..N, each with its own 32-character random token stored in the database, and opens the menu.
**Tables & QR codes** then shows and prints one QR code per table.

Health check: `GET http://localhost:5080/api/health`.

## 3. Tables, staff and sign-in links

### Table QR codes

Each table's QR code holds `{frontend}/t/{tableToken}`. The token is the only way to reach a table: there is no public
list of tables and customers never send a table id. "My orders" shows the orders on that table's current bill, so
anyone at the table sees the same list, and other tables see nothing of it. After the cashier opens a new session, the
next guests start with an empty list. A lost or photographed code can be replaced from **Tables & QR codes → New QR
code**; the old code stops working at once.

### Staff roles

| Role | Screen | Does |
|---|---|---|
| Admin | `/admin` | Everything: setup, menu, tables and QR codes, staff, billing, reports, settings. |
| Cashier | `/cashier` | Bills only: finalize and print (once the kitchen is done), take payment, open a new session. |
| Kitchen | `/kitchen` | One full screen of orders to cook; each shows **Accept**, then **Ready**. |
| Waiter | `/waiter` | One full screen of orders ready to serve; each shows **Take**, then **Served**. |

There is one screen per role. Under **Staff** the admin sets a token for each of the three screens: typed by hand
(8 to 32 letters, digits, `-` or `_`) or filled in with the **Random** button. The screen's sign-in link is
`{frontend}/{token}` (also shown as a QR code). Each token must be different from the others and from the admin token.
A short, readable token is easier to guess than a random one. The API enforces each role (`403` outside it). Changing
or removing a screen's token signs out every device that used the old one. The admin sidebar lists a screen only
once its token is set; opened from there it is just that screen, with no link back to the admin panel.

### Admin access

The admin panel opens from a private link:

```
https://your-restaurant-domain.com/{ADMIN_TOKEN}
http://localhost:3000/manthan-patel            ← during development, with the default token
```

> The default token `manthan-patel` is easy to guess, and anyone who guesses it gets full admin access. Before the
> site is reachable from the internet, regenerate it (Settings → Admin access) or set a random one.

Print the link for the current token at any time:

```powershell
cd backend
dotnet run -- --show-admin-url
```

How the link is protected:

- The frontend route `/{token}` sends the token to `POST /api/admin/auth/login` from the server side; the API compares
  it with `Admin:Token` in constant time, then with the staff tokens (rate limited to 10 attempts per minute per IP).
- On success the browser receives an **HttpOnly, SameSite=Strict** cookie (`rm_admin`; it does not time out) and is
  redirected with `303` to the role's clean URL (`/admin`, `/cashier`, `/kitchen` or `/waiter`), so the token does not
  stay in the address bar. Every response on the
  way sends `Referrer-Policy: no-referrer`, so the token is never leaked in a `Referer` header.
- Every `/api/admin/*` endpoint requires that cookie (checked on the server). The token is never returned by any
  public endpoint and never appears in the customer menu or in frontend code.
- A wrong token redirects to the home page and reveals nothing.

> `appsettings.json` contains the admin token. Do not commit it to a shared or public repository with a real token in
> it; for deployments, prefer the `Admin__Token` environment variable or regenerate the token on the server.

## 4. Change or regenerate the admin token

Changing the token **immediately signs out every admin session** that used the old one (the session cookie carries a
fingerprint of the token it was issued for). Choose any one of these:

| Way | How | Notes |
|---|---|---|
| Admin panel | **Settings → Admin access → Regenerate admin link** | Shows the new link once; you stay signed in on that device. |
| Command line | `dotnet run -- --regenerate-admin-token` (in `backend`) | Prints the new link. Works while the API is running or stopped. |
| Edit the file | Set `Admin:Token` in `backend/appsettings.json` | 8–128 characters from `A–Z a–z 0–9 _ -` (use 32 random ones for real security). Applied without a restart. |
| Reset to a new random one | Set `"Token": ""` and restart the API | A new token is generated and logged on startup. |
| Environment variable | `Admin__Token=...` | Overrides `appsettings.json`. While it is set, the first two options are refused or warn, because the variable would win; change the variable instead. |

The built-in options use a cryptographically secure generator. To make a token yourself, use one too
(PowerShell; prints 32 URL-safe characters):

```powershell
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
[Convert]::ToBase64String($b).Replace('+','-').Replace('/','_')
```

## 5. Configuration

All settings live in `backend/appsettings.json`; `appsettings.Development.json` (used by `dotnet run`) and
`appsettings.Production.json` (used when published: no sample data, quieter logs) add to it. Any setting can be
overridden with an environment variable (`:` becomes `__`).

| Key | Default | Meaning |
|---|---|---|
| `ConnectionStrings:DefaultConnection` | LocalDB, database `RestroMenuDb` | SQL Server connection string. |
| `Admin:Token` | `manthan-patel` (generated if empty) | Secret admin link token (see above). |
| `Admin:SecureCookie` | `false` | Set `true` in production behind HTTPS so the admin cookie is sent over HTTPS only. |
| `App:FrontendUrl` | `http://localhost:3000` | Public address of the frontend; used to print admin links. |
| `App:TimeZoneId` | `""` (server's zone) | Restaurant time zone for "today" and daily reports, e.g. `India Standard Time` or `Asia/Kolkata`. |
| `Seed:SampleData` | `true` | Seed the demo menu into an empty database (tables come from setup). |
| `Uploads:MaxFileSizeMB` | `5` | Max image upload size (JPEG, PNG, GIF, WebP). |
| `RateLimits:AdminLoginPerMinute` | `10` | Admin login attempts per minute per IP. |
| `RateLimits:OrdersPerMinute` | `120` | Orders per minute per IP. The frontend proxy forwards all customers from one address, so keep this generous. |

### Environment variable examples

PowerShell:

```powershell
$env:ConnectionStrings__DefaultConnection = "Server=.\SQLEXPRESS;Database=RestroMenuDb;Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True"
$env:Admin__Token        = "replace-with-32-random-characters"
$env:Admin__SecureCookie = "true"
$env:App__FrontendUrl    = "https://menu.your-restaurant.com"
$env:App__TimeZoneId     = "India Standard Time"
$env:Seed__SampleData    = "false"
$env:ASPNETCORE_URLS     = "http://localhost:5080"
dotnet run
```

bash:

```bash
export ConnectionStrings__DefaultConnection="Server=localhost;Database=RestroMenuDb;User Id=restro;Password=...;Encrypt=True;TrustServerCertificate=True"
export Admin__Token="replace-with-32-random-characters"
export Admin__SecureCookie=true
export App__FrontendUrl="https://menu.your-restaurant.com"
export App__TimeZoneId="Asia/Kolkata"
export Seed__SampleData=false
```

## 6. Database

- Migrations live in `Migrations/` and are applied automatically at startup.
- Uploaded images are stored in `App_Data/uploads` and served at `/uploads/...`. Back up this folder
  together with the database.

Reset to a fresh database with sample data (stop the API first):

```powershell
cd backend
dotnet tool restore
dotnet tool run dotnet-ef database drop --force
dotnet run                          # re-creates and re-seeds; the admin sees the setup screen again
```

After changing entities, add a migration:

```powershell
cd backend
dotnet tool run dotnet-ef migrations add <Name> --output-dir Migrations
```

## 7. How it is built

```
backend/
  .config/                     dotnet-tools.json (pins the dotnet-ef tool)
  App_Data/uploads/            uploaded images (runtime data, not in source control)
  Controllers/                 public endpoints: menu, table by QR token, orders, health — one controller per file
    Admin/                     everything behind the sign-in cookie (auth, setup, staff, kitchen, waiter, dashboard,
                               settings, categories, menu items, tables, orders, bills, reports, uploads)
  DataContext/                 AppDbContext (constraints, indexes), DbInitializer (migrate + seed), TableLock
  Helpers/                     AppException + handler (ProblemDetails with a `code`), Money, RestaurantClock,
                               Themes, ImageUrls, AdminAuth + StaffRoles constants, AccessTokens (random
                               32-character tokens), admin-token file + CLI helpers
  Interface/                   one interface per service (IOrderService, IBillingService, …)
  Migrations/                  EF Core migrations
  Models/                      entities and enums
    Dtos/                      request/response contracts with validation attributes
  Properties/launchSettings.json
  Services/                    business rules implementing the interfaces (orders, billing, reports, admin token, …)
  RestroMenu.Tests/            integration tests (real API in memory + its own LocalDB database)
  appsettings.json             settings, including the admin token
  appsettings.Development.json / appsettings.Production.json
  Program.cs                   service registration, cookie auth, rate limits, security headers, pipeline
  RestroMenu.csproj · RestroMenu.sln · RestroMenu.http (sample requests)
```

Controllers depend only on the interfaces in `Interface/`; `Program.cs` maps each interface to its service
(`AddScoped<IOrderService, OrderService>()` and so on).

### Data model

```
RestaurantSettings (single row: name, address, currency, tax %, receipt footer, theme)

Category 1 ──< MenuItem                        price, veg/non-veg/egg, availability, soft delete

RestaurantTable 1 ──< Bill 1 ──< Order 1 ──< OrderItem   item name + unit price copied at order time
   (AccessToken)         └──< BillItem                   combined lines frozen when the bill is finalized
OrderItem / BillItem >── MenuItem (optional link, kept for reports even if the dish is deleted)

StaffUser                name, role (Cashier / Kitchen / Waiter), AccessToken, active, last sign-in
```

- Table and staff tokens are `varchar(32)` with a binary collation and a unique index, so they match exactly
  (case-sensitive) and can never repeat.
- Each order has a kitchen status: **New** (placed) → **Preparing** (kitchen accepted it) → **Ready** (kitchen finished
  it) → **Taken** (a waiter is carrying it) → **Served** (waiter confirmed), with `ReadyAt` and `ServedAt` times.

- **One active bill per table**: a filtered unique index (`UX_Bills_OneActivePerTable`, status Open or Finalized)
  makes a second active bill impossible even under concurrent requests.
- **Price history**: orders copy each dish's name and price, so editing a price affects new orders only.
- Money columns are `decimal(12,2)`; check constraints guard quantities (1–100), totals and status transitions.
- Categories, dishes and tables use soft delete (`IsDeleted`, `DeletedAt`); every table has `CreatedAt`/`UpdatedAt`.

### Bill lifecycle

```
          customer orders (any number)          cashier: Print bill                cashier: Mark as paid
  (none) ───────────────────────────► Open ──────────────────────────► Finalized ──────────────────────────► Closed
                                        │                                (locked, bill number,            (table available;
                                        │ all orders cancelled           unpaid or paid)                  next order opens
                                        └──────────────► Voided                                           a new bill)
```

| Table status shown in admin | Meaning |
|---|---|
| Available | No active bill. |
| Occupied | Bill is open and receiving orders. |
| Bill Pending | Bill finalized, payment not recorded yet. |
| Bill Closed | Bill finalized and paid; waiting for staff to open a new session. |
| Inactive | Table switched off; customers cannot order for it. |

### Concurrency and money rules

- Placing an order, finalizing, cancelling, paying, closing and voiding all run in a database transaction that first
  takes an exclusive per-table lock (`sp_getapplock`). An order can therefore never be added to a bill that is being
  finalized: it either lands before the lock and is included, or after it and is refused with `bill_finalized`.
- The cashier's screen sends the bill `Version` it was showing; if an order arrived since, finalization is refused
  with `bill_changed` and the screen reloads.
- Finalization is refused with `orders_not_ready` while any order on the bill is still New or Preparing. The kitchen's Ready
  tick (and its undo) take the same table lock, so the check and the tick can never interleave.
- Finalization is saved before the browser's print dialog opens. Printing never changes the bill.
- Orders carry an optional `clientRequestId`, so a retried submission is placed only once.
- Tax is applied to (subtotal − discount); amounts are rounded to 2 decimals, half away from zero. Sales reports count
  a bill on the day it was finalized, in the restaurant's time zone.

## 8. Tests

```powershell
cd backend
dotnet test RestroMenu.sln
```

(The folder holds both `RestroMenu.sln` and `RestroMenu.csproj`, so `dotnet build` and `dotnet test` need the solution
name; `dotnet run` does not.)

The 54 integration tests start the real API in memory against separate LocalDB databases (`RestroMenuDb_Tests` and
`RestroMenuDb_Tests_Fresh`, created and dropped by the run; the application database is never touched). They cover
admin and staff sign-in, role permissions, first-run setup, table QR tokens, the floor plan, the kitchen → waiter → cashier flow and
its billing gate, ordering, price snapshots, idempotent retries, finalization and locking, stale-version refusal,
cancellation, validation, table rules, rounding, and two concurrency races (simultaneous first orders; orders racing
finalization).

## 9. Deploying to production

- Use a full SQL Server (Express is fine) instead of LocalDB and set `ConnectionStrings__DefaultConnection`.
- Publish: `dotnet publish RestroMenu.csproj -c Release -o ./publish`, run `RestroMenu.exe` (or `dotnet RestroMenu.dll`)
  as a service, e.g. on `http://localhost:5080` behind the frontend.
- Serve the site over HTTPS and set `Admin__SecureCookie=true`, `App__FrontendUrl`, `App__TimeZoneId`,
  `Seed__SampleData=false`.
- Keep the API private (only the frontend server needs to reach it); `X-Forwarded-*` headers are trusted from
  localhost only.
- Back up the database and `App_Data/uploads`.
