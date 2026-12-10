using System.Security.Claims;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using RestroMenu.DataContext;
using RestroMenu.Helpers;
using RestroMenu.Interface;
using RestroMenu.Services;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// CLI helpers: --regenerate-admin-token / --show-admin-url
if (AdminTokenCli.TryHandle(args, builder.Environment.ContentRootPath, builder.Configuration)) return;

var config = builder.Configuration;

// ---------- Data ----------
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(config.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("ConnectionStrings:DefaultConnection is not configured.")));

// ---------- Application services ----------
builder.Services.AddSingleton<IAdminTokenService, AdminTokenService>();
builder.Services.AddSingleton<RestaurantClock>();
builder.Services.AddScoped<ISettingsService, SettingsService>();
builder.Services.AddScoped<IMenuService, MenuService>();
builder.Services.AddScoped<ICategoryService, CategoryService>();
builder.Services.AddScoped<IMenuItemService, MenuItemService>();
builder.Services.AddScoped<ITableService, TableService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IBillingService, BillingService>();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddScoped<IUploadService, UploadService>();
builder.Services.AddScoped<ISetupService, SetupService>();
builder.Services.AddScoped<IStaffService, StaffService>();
builder.Services.AddScoped<IKitchenService, KitchenService>();

// ---------- Back-office authentication (admin or staff link token → HttpOnly cookie) ----------
builder.Services.AddDataProtection().SetApplicationName("RestroMenu");
builder.Services.AddAuthentication(AdminAuth.Scheme)
    .AddCookie(AdminAuth.Scheme, o =>
    {
        o.Cookie.Name = AdminAuth.CookieName;
        o.Cookie.HttpOnly = true;
        o.Cookie.SameSite = SameSiteMode.Strict;
        o.Cookie.Path = "/";
        o.Cookie.SecurePolicy = config.GetValue("Admin:SecureCookie", false)
            ? CookieSecurePolicy.Always
            : CookieSecurePolicy.SameAsRequest;
        // Sessions don't time out: a device stays signed in until it signs out or its token is changed or removed
        // (checked on every request below). Browsers cap cookie lifetime, so the cookie is renewed as it is used.
        o.ExpireTimeSpan = TimeSpan.FromDays(3650);
        o.SlidingExpiration = true;

        // An API never redirects to a login page.
        o.Events.OnRedirectToLogin = ctx => { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return Task.CompletedTask; };
        o.Events.OnRedirectToAccessDenied = ctx => { ctx.Response.StatusCode = StatusCodes.Status403Forbidden; return Task.CompletedTask; };

        // Checked on every request: a session stops working as soon as its link is regenerated, and a staff session
        // also when the user is deactivated, deleted or given a different role.
        o.Events.OnValidatePrincipal = async ctx =>
        {
            var principal = ctx.Principal;
            var role = principal?.FindFirstValue(ClaimTypes.Role);
            var fingerprint = principal?.FindFirstValue(AdminAuth.FingerprintClaim);
            var services = ctx.HttpContext.RequestServices;

            var valid = role == StaffRoles.Admin
                ? fingerprint == services.GetRequiredService<IAdminTokenService>().CurrentFingerprint
                : role is not null
                  && int.TryParse(principal!.FindFirstValue(AdminAuth.StaffIdClaim), out var staffId)
                  && await services.GetRequiredService<IStaffService>()
                      .IsSessionValidAsync(staffId, role, fingerprint, ctx.HttpContext.RequestAborted);

            if (!valid)
            {
                ctx.RejectPrincipal();
                await ctx.HttpContext.SignOutAsync(AdminAuth.Scheme);
            }
        };
    });
builder.Services.AddAuthorization();

// ---------- API ----------
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<AppExceptionHandler>();
builder.Services.Configure<ApiBehaviorOptions>(o =>
{
    // Validation errors keep the default ValidationProblemDetails but get a readable summary in "detail".
    o.InvalidModelStateResponseFactory = ctx =>
    {
        var problem = new ValidationProblemDetails(ctx.ModelState)
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = string.Join(" ", ctx.ModelState.Values.SelectMany(v => v.Errors).Select(e => e.ErrorMessage).Distinct())
        };
        problem.Extensions["code"] = "validation_failed";
        return new BadRequestObjectResult(problem) { ContentTypes = { "application/problem+json" } };
    };
});
builder.Services.AddOpenApi();

// The Next.js frontend proxies /api and /uploads to this API, so trust X-Forwarded-* from loopback proxies.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    static string Key(HttpContext ctx) => ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    o.AddPolicy("admin-login", ctx => RateLimitPartition.GetFixedWindowLimiter(Key(ctx), _ => new FixedWindowRateLimiterOptions
    {
        PermitLimit = config.GetValue("RateLimits:AdminLoginPerMinute", 10),
        Window = TimeSpan.FromMinutes(1)
    }));
    o.AddPolicy("place-order", ctx => RateLimitPartition.GetFixedWindowLimiter(Key(ctx), _ => new FixedWindowRateLimiterOptions
    {
        PermitLimit = config.GetValue("RateLimits:OrdersPerMinute", 30),
        Window = TimeSpan.FromMinutes(1)
    }));
    o.OnRejected = async (ctx, ct) =>
    {
        ctx.HttpContext.Response.ContentType = "application/problem+json";
        await ctx.HttpContext.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = 429,
            Title = "Too Many Requests",
            Detail = "Too many attempts. Please wait a minute and try again.",
            Extensions = { ["code"] = "rate_limited" }
        }, ct);
    };
});

var app = builder.Build();

// ---------- Startup: admin token + database ----------
app.Services.GetRequiredService<IAdminTokenService>().EnsureConfigured();
await DbInitializer.InitializeAsync(app.Services);

var uploadsPath = UploadService.UploadsPath(app.Environment.ContentRootPath);
Directory.CreateDirectory(uploadsPath);

// ---------- Pipeline ----------
app.UseForwardedHeaders();
app.UseExceptionHandler();

app.Use(async (ctx, next) =>
{
    ctx.Response.Headers.XContentTypeOptions = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    if (ctx.Request.Path.StartsWithSegments("/api"))
        ctx.Response.Headers.CacheControl = "no-store";
    await next();
});

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsPath),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "public, max-age=604800, immutable"
});

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();                 // /openapi/v1.json
    app.MapScalarApiReference();      // /scalar (interactive API docs)
}

app.MapControllers();

app.Run();

public partial class Program;
