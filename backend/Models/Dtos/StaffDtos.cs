using System.ComponentModel.DataAnnotations;
using RestroMenu.Models;

namespace RestroMenu.Models.Dtos;

/// <summary>A staff screen's account as the admin sees it. AccessToken is the secret in its sign-in link (/{token}).</summary>
public record StaffUserDto(
    int Id, string Name, StaffRole Role, bool IsActive, string AccessToken, DateTime? LastLoginAt, DateTime CreatedAt);

public class RoleTokenRequest
{
    /// <summary>8 to 32 letters, digits, '-' or '_'. Becomes the sign-in link {frontend}/{token}.</summary>
    [Required(ErrorMessage = "Enter a token."), StringLength(32, MinimumLength = 8, ErrorMessage = "The token must be 8 to 32 characters.")]
    public string Token { get; set; } = string.Empty;
}

/// <summary>An order on the kitchen or waiter screen.</summary>
public record KitchenOrderDto(
    int Id, string OrderReference, int TableNumber, string? TableName, KitchenStatus KitchenStatus,
    DateTime PlacedAt, DateTime? ReadyAt, string? Note, int TotalQuantity, IReadOnlyList<KitchenLineDto> Items);

public record KitchenLineDto(string ItemName, DietType DietType, int Quantity);
