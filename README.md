# Restro Menu — QR table ordering for a restaurant

A digital menu and ordering system for **one restaurant**. Every table has its own QR code: guests scan it, browse a
menu that turns like a book, and order from their phone. Orders flow to the kitchen, then the waiter, and the cashier
prints the bill.

| Who | Screen | What they do |
|---|---|---|
| Guest | `/t/{tableToken}` (from the table's QR code) | Browse the menu, place orders, follow "My orders" |
| Kitchen | `/kitchen` | Accept new orders, mark them ready |
| Waiter | `/waiter` | Take ready orders to the table, mark them served |
| Cashier | `/cashier` | Bills and payments. A bill can't be printed until the kitchen has finished every order |
| Admin | `/admin` | First-run setup, dashboard, orders, tables and QR codes, floor plan, staff, categories, dishes, bill history, reports, menu themes, settings |

There are no passwords: each staff member signs in with a secret link, which is exchanged for an HttpOnly cookie.

| Layer | Tech |
|---|---|
| Backend | ASP.NET Core 10 Web API · EF Core 10 · SQL Server / LocalDB |
| Frontend | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Framer Motion |

## Quick start (Windows)

Requirements: .NET 10 SDK, Node.js 20.9+, SQL Server LocalDB (installed with Visual Studio or SQL Server Express).

```powershell
# 1. Backend: http://localhost:5080 (creates the database and a sample menu on first start)
cd backend
dotnet run

# 2. Frontend: http://localhost:3000 (in a second terminal)
cd frontend
npm install
npm run dev
```

Open the **admin link**: `http://localhost:3000/<admin-token>`, where the token is `Admin:Token` in
`backend/appsettings.json`. If that value is empty, the backend generates a random 32-character token on start,
saves it there and prints the full admin link in its console. On first use, the setup screen asks for the restaurant
name, number of tables, currency and tax. Then print the table QR codes from **Tables & QR codes**.

> **Before you deploy:** replace the sample admin token with your own (or clear it to get a random one). Anyone who
> knows the admin link can open the admin panel.

## Documentation

- [backend/README.md](backend/README.md): configuration, tables and QR tokens, staff roles, deployment
- [backend/API.md](backend/API.md): full API reference (interactive docs at `http://localhost:5080/scalar` in Development)
- [frontend/README.md](frontend/README.md): frontend setup, themes and screens

## Structure

```
backend/    ASP.NET Core API: Controllers, Services, Models, DataContext (EF Core), Migrations
frontend/   Next.js app: customer menu, admin panel, cashier / kitchen / waiter screens
```
