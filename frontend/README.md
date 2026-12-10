# Restro Menu — Frontend (Next.js)

Customer menu, table ordering, the admin panel and the cashier, kitchen and waiter screens for a single restaurant.
It talks to the ASP.NET Core API in [`../backend`](../backend/README.md).

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion
- Mobile-first customer menu that turns like a book, ten switchable themes, opened from each table's own QR code
- Admin panel: first-run setup, dashboard, billing, orders, tables and QR codes, staff, categories, dishes, bill
  history, reports, themes, settings
- One focused full-screen page each for Cashier, Kitchen and Waiter

## 1. Requirements

- Node.js 20.9 or newer (`node --version`)
- The backend API running (by default on `http://localhost:5080`)

## 2. Run it

```powershell
cd frontend
npm install
npm run dev
```

Open the admin panel with the admin link **http://localhost:3000/manthan-patel** (the default token; print the
current link with `dotnet run -- --show-admin-url` in `backend`, and see the backend README for changing it). The
first visit shows the setup screen; after it, **Tables & QR codes** has a QR code per table.

You can keep using `localhost` on the PC: table QR codes and staff sign-in links automatically use the PC's network
address instead (for example `http://192.168.1.20:3000/t/...`, the "Network" address `npm run dev` prints), so phones on
the same Wi-Fi can open them. The dev server also allows that address, which `next dev` would otherwise refuse. If the
PC's address changes, restart `npm run dev` and print the QR codes again. If a phone can't connect at all, allow
Node.js through Windows Firewall for private networks.

Production build:

```powershell
npm run build
npm run start            # serves on port 3000; use `npm run start -- -p 8080` for another port
```

Checks: `npm run lint` and `npx tsc --noEmit`.

## 3. Configuration

Copy `.env.example` to `.env.local` and adjust:

| Variable | Default | Meaning |
|---|---|---|
| `API_URL` | `http://localhost:5080` | Where this server reaches the backend API. Server-side only; never sent to browsers. |
| `PUBLIC_SITE_URL` | *(empty)* | Address printed on QR codes and staff links, e.g. `https://menu.your-restaurant.com`. Empty: the address the admin panel is open on, or this computer's network address when it is open on `localhost`. Read at run time. |

`API_URL` is read when the app is **built** (for the `/api` and `/uploads` proxy) and when it **runs** (for the admin
link exchange), so set it in both places, e.g. `$env:API_URL="http://localhost:5080"; npm run build; npm run start`.

## 4. How it works

The browser only ever talks to this app. Requests to `/api/*` and `/uploads/*` are proxied to the backend, so the admin
session cookie is same-origin (HttpOnly, SameSite=Strict) and the API does not need to be exposed publicly.

| URL | What it is |
|---|---|
| `/` | Welcome page: "Scan the QR code on your table". There is no menu without a table's QR code. |
| `/t/{tableToken}` | Customer menu for that one table (what its QR code opens): a cover page, then one page per category (dishes sorted by price). Prev/next buttons, swipe or arrow keys turn pages. Selections persist across pages and reloads. An unknown or replaced code shows "This QR code isn't valid anymore". |
| `/{token}` | Sign-in link for the admin and for every staff member. A server route exchanges the token for the session cookie and redirects (`303`) to the role's screen (`/admin`, `/cashier`, `/kitchen`, `/waiter`), so the token does not stay in the address bar. `Referrer-Policy: no-referrer` everywhere. A wrong token goes back to `/`. |
| `/admin` … | Admin panel. Shows the setup screen until setup is done. |
| `/cashier` | Cashier screen: the billing workspace only. |
| `/kitchen` | Kitchen screen: one full page of orders to cook, each showing **Accept**, then **Ready** (with Undo). |
| `/waiter` | Waiter screen: one full page of orders ready to serve, each showing **Take**, then **Served**. |
| `/receipt/{billId}` | Printable 80 mm thermal receipt (Admin and Cashier). |
| `/preview?theme=premium-dark` | Theme preview used by the admin Themes page. Ordering is disabled and nothing is saved on the device. |

Staff screens refresh every 5 seconds and chime for new orders (sound toggle in the top bar). Opening another role's
screen shows "This is the … screen" with a button back to your own.

### Floor plan (Admin → Tables & QR codes → Floor plan)

**Arrange tables** opens a blank floor (16 × 10 blocks). Drag tables onto it from the tray below; they snap in
quarter-block steps, so any gap is possible, and they cannot overlap. Click a table to change its seats (2 seats ¾
block, 4 seats 1 block, 6 seats 1½, 8 seats 2 …), turn it, or take it off the floor; arrow keys move it one small
step. **Tidy rows** lays everything out in neat rows as a starting point. After **Save floor plan** the tab shows
the floor zoomed to the tables, with live status colours; clicking a table opens the same options as the grid.

### Customer flow

1. Scan the table's QR code. The header shows the table number.
2. Tick dishes (a quantity stepper and the line subtotal appear) on any page; a floating bar shows items, quantity and
   the estimated amount.
3. **Proceed to Order** → review → **Place Order**. The confirmation shows the order reference (`OR-XXXXXX`).
   Customers can keep ordering; every order joins the table's bill.
4. **My orders** lists every order on this table's current bill, from any phone at the table, with its progress:
   Sent to the kitchen → Being prepared → Ready → On its way to you → Served. Other tables cannot see it.
5. After the cashier finalizes the bill, further orders are refused with a message to contact staff, until staff open a
   new session for the table. The next guests start with an empty **My orders**.

### Kitchen → Waiter → Cashier

1. **Kitchen** taps **Accept** on a new order (it shows as in progress), then **Ready** when it is cooked. It moves to
   the waiter's screen.
2. **Waiter** taps **Take** when picking it up, then **Served** once it is on the table.
3. **Cashier** (or Admin → Billing) picks the table: combined items, the full order history with each order's kitchen
   status, subtotal, tax and estimated total. While any order is still in the kitchen, the button reads
   **Waiting for kitchen** and the bill cannot be finalized or printed (the API refuses it too).
4. **Print bill**: optional discount (percent or amount) → the bill is calculated, saved and locked on the server
   **first**, then the receipt prints. Reprint any time from the bill or from Bill History.
5. **Mark as paid**: choose the payment method (and a discount, if the bill was not printed yet) and confirm. The bill
   is finalized, paid and closed in one step, and the table is free for the next guests.
6. The list on the left has two tabs: **All** shows every bill of today, including the paid ones, with the day's
   collection; **Open** shows only tables that are still ordering. Yesterday's paid bills move to Bill History.

The admin panel refreshes on its own and plays a short sound for new orders (toggle in the sidebar).

### Themes

Ten themes (Modern Minimal, Premium Dark, Classic Restaurant, Royal Heritage, Coastal Breeze, Rustic Café, and four flat plain-colour ones: Plain Paper, Chalkboard, Ocean Block, Sunny Poster) restyle the same menu
pages through CSS variables and card layouts; no page is duplicated. Preview and apply them under **Admin → Menu Themes**
(also selectable in Settings). The choice is stored in the database and reaches customers on their next menu refresh
(at most a minute; immediately on reload).

## 5. Project structure

```
src/
  app/
    page.tsx               welcome page ("scan the QR code on your table")
    t/[token]/             customer menu for one table
    preview/               theme preview
    [token]/route.ts       admin and staff sign-in link → session cookie exchange
    admin/                 admin pages (layout.tsx holds the shell, auth check and setup screen);
                           link-origin/route.ts gives QR codes the PC's network address
    (staff)/               cashier, kitchen and waiter screens
    receipt/[id]/          printable receipt
    globals.css            Tailwind + the ten theme palettes
  components/
    menu/                  menu book, pages, item cards per theme, checkout, my orders
    admin/                 admin shell, setup wizard, QR cards, UI kit (buttons, forms, modals, toasts, tables), charts
    billing/               billing workspace shared by Admin → Billing and the cashier screen
    staff/                 staff shell, sign-in gates, order cards, kitchen and waiter boards
  lib/                     API client, types, formatting and money math, cart storage, themes, roles, session, links
```
