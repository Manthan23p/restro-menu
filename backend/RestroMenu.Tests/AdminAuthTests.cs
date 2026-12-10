using System.Net;
using System.Net.Http.Json;
using RestroMenu.Helpers;
using RestroMenu.Services;
using RestroMenu.Models.Dtos;

namespace RestroMenu.Tests;

[Collection("api")]
public class AdminAuthTests(ApiFactory api)
{
    [Theory]
    [InlineData("GET", "/api/admin/dashboard")]
    [InlineData("GET", "/api/admin/settings")]
    [InlineData("GET", "/api/admin/bills/active")]
    [InlineData("GET", "/api/admin/orders")]
    [InlineData("GET", "/api/admin/tables")]
    [InlineData("GET", "/api/admin/reports/daily")]
    [InlineData("POST", "/api/admin/categories")]
    [InlineData("POST", "/api/admin/bills/1/finalize")]
    [InlineData("POST", "/api/admin/auth/regenerate-token")]
    [InlineData("GET", "/api/admin/setup")]
    [InlineData("GET", "/api/admin/staff")]
    [InlineData("GET", "/api/admin/kitchen/orders")]
    [InlineData("GET", "/api/admin/waiter/orders")]
    public async Task Admin_endpoints_require_a_session(string method, string url)
    {
        var response = await api.Client().SendAsync(new HttpRequestMessage(new HttpMethod(method), url) { Content = JsonContent.Create(new { }) });
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("wrong-token-wrong-token-wrong-tok")]
    [InlineData("TestToken_0123456789abcdefABCDEx")] // differs in the last character
    [InlineData("")]
    public async Task Login_with_a_wrong_token_is_refused_without_a_cookie(string token)
    {
        var response = await api.Client().PostAsJsonAsync("/api/admin/auth/login", new { token });
        Assert.True(response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.BadRequest, $"got {(int)response.StatusCode}");
        Assert.False(response.Headers.Contains("Set-Cookie"));
    }

    [Fact]
    public async Task Login_issues_an_HttpOnly_SameSite_Strict_cookie_that_grants_access()
    {
        var client = api.Client();
        var response = await client.PostAsJsonAsync("/api/admin/auth/login", new { token = ApiFactory.TestToken });

        Assert.Equal("Admin", (await response.Read<LoginResultDto>()).Role);
        var cookie = Assert.Single(response.Headers.GetValues("Set-Cookie"), c => c.StartsWith(AdminAuth.CookieName + "="));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=strict", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(ApiFactory.TestToken, cookie); // the cookie is an encrypted ticket, not the token

        var me = await client.GetJson<SessionDto>("/api/admin/auth/me");
        Assert.True(me.Authenticated);
        Assert.Equal("Admin", me.Role);
        Assert.True(me.SetupCompleted);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/admin/dashboard")).StatusCode);
    }

    [Fact]
    public async Task Logout_ends_the_session()
    {
        var client = await api.AdminClient();
        Assert.Equal(HttpStatusCode.NoContent, (await client.Post("/api/admin/auth/logout")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/admin/auth/me")).StatusCode);
    }

    [Theory]
    [InlineData("/api/menu")]
    [InlineData("/api/health")]
    [InlineData("/api/admin/settings")]
    [InlineData("/api/admin/tables")]
    [InlineData("/api/admin/staff")]
    public async Task No_response_ever_contains_the_admin_token(string url)
    {
        var client = await api.AdminClient();
        var body = await client.GetStringAsync(url);
        Assert.DoesNotContain(ApiFactory.TestToken, body);
    }

    [Fact]
    public void Generated_tokens_are_32_url_safe_characters_and_unique()
    {
        var tokens = Enumerable.Range(0, 200).Select(_ => AdminTokenService.Generate()).ToList();
        Assert.All(tokens, t => Assert.Matches("^[A-Za-z0-9_-]{32}$", t));
        Assert.All(tokens, t => Assert.True(AdminTokenService.IsWellFormed(t)));
        Assert.Equal(tokens.Count, tokens.Distinct().Count());
    }

    [Theory]
    [InlineData("manthan-patel", true)]          // a fixed, owner-chosen admin token
    [InlineData("6bKRybyrTdDCt3Hf3CvtGRXHLLOPUPlZ", true)]
    [InlineData("short", false)]                 // under 8 characters
    [InlineData("has space here", false)]
    [InlineData("../../etc/passwd", false)]
    public void Configured_admin_tokens_may_be_any_8_to_128_url_safe_characters(string token, bool valid) =>
        Assert.Equal(valid, AdminTokenService.IsWellFormed(token));
}
