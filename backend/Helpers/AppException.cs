namespace RestroMenu.Helpers;

/// <summary>A business-rule or validation failure that should be returned to the client as a ProblemDetails response.</summary>
public class AppException(int statusCode, string message, string? code = null, object? details = null) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
    public string? Code { get; } = code;
    public object? Details { get; } = details;

    public static AppException BadRequest(string message, string? code = "invalid_request") => new(400, message, code);
    public static AppException NotFound(string message) => new(404, message, "not_found");
    public static AppException Conflict(string message, string? code = "conflict", object? details = null) => new(409, message, code, details);
}
