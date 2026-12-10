namespace RestroMenu.Helpers;

public static class ImageUrls
{
    /// <summary>
    /// Accepts images uploaded through the API (/uploads/...) or absolute http(s) URLs. Anything else is rejected,
    /// so values like "javascript:" can never reach an &lt;img src&gt;.
    /// </summary>
    public static string? Normalize(string? url, string fieldName)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        url = url.Trim();

        if (url.StartsWith("/uploads/", StringComparison.Ordinal) && !url.Contains("..", StringComparison.Ordinal))
            return url;

        if (Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp))
            return uri.ToString();

        throw AppException.BadRequest($"{fieldName} must be an uploaded image or an http(s) URL.");
    }
}
