using Backend.DTOs;

namespace Backend.Hubs;

public interface IChatClient
{
    Task ReceiveMessage(string user, string message, DateTime sentAt, string? roomName);
    Task ReceiveBroadcast(string user, string message, DateTime sentAt);
    Task ReceivePrivateMessage(string user, string message, DateTime sentAt);
    Task ReceiveTypingIndicator(string user, bool isTyping, string? roomName);
    Task ReceiveReadReceipt(string user, string messageId);
    Task ReceiveServerTime(string serverTime, int connectedUsers);
    Task ReceiveOnlineUsers(string[] users);
    Task ReceiveRoomJoined(string roomName, string[] users);
    Task ReceiveRoomLeft(string roomName);
    Task ReceiveError(string message);
    Task ReceiveProgress(string title, int percentComplete, string? message);
    Task ReceiveConnectionInfo(ConnectionSnapshot connection);
    Task UserConnected(string userName, string connectionId);
    Task UserDisconnected(string userName, string connectionId, string? reason);
}
