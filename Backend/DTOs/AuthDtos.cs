namespace Backend.DTOs;

public record RegisterRequest(string Username, string Email, string Password);
public record LoginRequest(string Username, string Password);
public record AuthResponse(string Token, string Username, string Email);
public record SendMessageRequest(string Content, string? RoomName, bool IsBroadcast, bool IsPrivate, string? RecipientUsername);
public record RoomRequest(string Name, string Description);
public record NotificationRequest(string Title, string Message, string? Category);
public record ProgressUpdateRequest(string Title, int PercentComplete, string? Message);
