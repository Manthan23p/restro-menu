namespace RestroMenu.Helpers;

public static class Money
{
    public static decimal Round(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    public static bool HasAtMostTwoDecimals(decimal value) => decimal.Round(value, 2) == value;
}
