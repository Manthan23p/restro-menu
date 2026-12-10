namespace RestroMenu.Helpers;

/// <summary>
/// Converts between UTC (how timestamps are stored) and the restaurant's local time zone
/// (how "today", daily and monthly reports are defined). Configure App:TimeZoneId, otherwise the server's zone is used.
/// </summary>
public sealed class RestaurantClock
{
    public TimeZoneInfo TimeZone { get; }

    public RestaurantClock(IConfiguration configuration, ILogger<RestaurantClock> logger)
    {
        var id = configuration["App:TimeZoneId"];
        if (string.IsNullOrWhiteSpace(id))
        {
            TimeZone = TimeZoneInfo.Local;
            return;
        }

        try
        {
            TimeZone = TimeZoneInfo.FindSystemTimeZoneById(id);
        }
        catch (Exception ex) when (ex is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            logger.LogWarning("Time zone '{TimeZoneId}' not found; falling back to the server time zone.", id);
            TimeZone = TimeZoneInfo.Local;
        }
    }

    public DateTime UtcNow => DateTime.UtcNow;

    public DateOnly Today => DateOnly.FromDateTime(ToLocal(DateTime.UtcNow));

    public DateTime ToLocal(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), TimeZone);

    public DateOnly LocalDate(DateTime utc) => DateOnly.FromDateTime(ToLocal(utc));

    /// <summary>UTC instant at which the given local calendar day starts.</summary>
    public DateTime StartOfDayUtc(DateOnly day) =>
        TimeZoneInfo.ConvertTimeToUtc(day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified), TimeZone);

    /// <summary>[start, end) UTC range covering local days from..to inclusive.</summary>
    public (DateTime StartUtc, DateTime EndUtc) RangeUtc(DateOnly from, DateOnly to) =>
        (StartOfDayUtc(from), StartOfDayUtc(to.AddDays(1)));
}
