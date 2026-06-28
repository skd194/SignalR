using System.ComponentModel.DataAnnotations;

namespace Backend.DTOs;

// NOTE: For positional records, MVC model validation reads attributes from the constructor
// PARAMETER, not the generated property. Using [property: Required] throws InvalidOperationException
// in ASP.NET Core ("validation metadata must be associated with the constructor parameter").
// So the attributes below target the parameter directly (no [property:] prefix).
public record RegisterRequest(
    [Required, StringLength(50, MinimumLength = 3)] string Username,
    [Required, EmailAddress] string Email,
    [Required, StringLength(100, MinimumLength = 6)] string Password);

public record LoginRequest(
    [Required] string Username,
    [Required] string Password);

public record AuthResponse(string Token, string Username, string Email);

public record SendMessageRequest(
    [Required, StringLength(1000)] string Content,
    string? RoomName,
    bool IsBroadcast,
    bool IsPrivate,
    string? RecipientUsername);

public record RoomRequest(
    [Required, StringLength(50)] string Name,
    [StringLength(250)] string Description);

public record NotificationRequest(
    [Required, StringLength(100)] string Title,
    [Required, StringLength(500)] string Message,
    string? Category);

public record ProgressUpdateRequest(string Title, int PercentComplete, string? Message);

public record ScheduledNotificationRequest(string UserName, NotificationRequest Notification, int DelaySeconds);

public record StreamItem(int Sequence, int PercentComplete, string Message, DateTime CreatedAt);

public record ConnectionSnapshot(
    string ConnectionId,
    string UserId,
    string UserName,
    DateTime ConnectedAt,
    string Transport,
    string[] JoinedGroups);
