using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace RestroMenu.Helpers;

/// <summary>Maps exceptions to RFC 7807 ProblemDetails responses with a stable "code" extension.</summary>
public sealed class AppExceptionHandler(IProblemDetailsService problemDetails, ILogger<AppExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken cancellationToken)
    {
        int status;
        string title;
        string detail;
        string? code;
        object? details = null;

        switch (exception)
        {
            case AppException app:
                status = app.StatusCode;
                title = TitleFor(status);
                detail = app.Message;
                code = app.Code;
                details = app.Details;
                break;
            case DbUpdateConcurrencyException:
                status = StatusCodes.Status409Conflict;
                title = TitleFor(status);
                detail = "This record was changed by someone else. Please reload and try again.";
                code = "concurrency_conflict";
                break;
            case DbUpdateException { InnerException: SqlException { Number: 2601 or 2627 } }:
                status = StatusCodes.Status409Conflict;
                title = TitleFor(status);
                detail = "A record with the same unique value already exists.";
                code = "duplicate";
                break;
            case DbUpdateException { InnerException: SqlException { Number: 547 } }:
                status = StatusCodes.Status409Conflict;
                title = TitleFor(status);
                detail = "The change violates a data rule (for example, the record is still in use).";
                code = "constraint_violation";
                break;
            case BadHttpRequestException bad:
                status = bad.StatusCode;
                title = TitleFor(status);
                detail = bad.Message;
                code = "bad_request";
                break;
            case OperationCanceledException when context.RequestAborted.IsCancellationRequested:
                status = 499;
                title = "Client Closed Request";
                detail = "The request was cancelled.";
                code = "cancelled";
                break;
            default:
                logger.LogError(exception, "Unhandled exception for {Method} {Path}", context.Request.Method, context.Request.Path);
                status = StatusCodes.Status500InternalServerError;
                title = TitleFor(status);
                detail = "An unexpected error occurred. Please try again.";
                code = "server_error";
                break;
        }

        context.Response.StatusCode = status;
        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        if (code is not null) problem.Extensions["code"] = code;
        if (details is not null) problem.Extensions["details"] = details;

        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = problem,
            Exception = exception
        });
    }

    private static string TitleFor(int status) => status switch
    {
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        409 => "Conflict",
        429 => "Too Many Requests",
        503 => "Service Unavailable",
        _ => "Error"
    };
}
