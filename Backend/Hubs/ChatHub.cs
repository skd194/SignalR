using System.Runtime.CompilerServices;
using System.Threading.Channels;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Connections.Features;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Backend.Hubs;

/// <summary>
/// The authenticated real-time endpoint for chat. A Hub is a transient dispatcher: SignalR
/// creates it for invocations, binds incoming arguments, and routes calls on Clients to browsers.
/// Durable data belongs in EF Core and cross-connection state belongs in ConnectionTracker.
/// </summary>
[Authorize]
public sealed class ChatHub : Hub<IChatClient>
{
    private readonly SignalRContext _db;
    private readonly ConnectionTracker _connections;
    private readonly ILogger<ChatHub> _logger;

    public ChatHub(SignalRContext db, ConnectionTracker connections, ILogger<ChatHub> logger)
    {
        _db = db;
        _connections = connections;
        _logger = logger;
    }

    public override async Task OnConnectedAsync()
    {
        var userId = Context.UserIdentifier ?? throw new HubException("The connection has no user identifier.");
        var userName = Context.User?.Identity?.Name ?? userId;
        var transport = Context.Features.Get<IHttpTransportFeature>()?.TransportType.ToString() ?? "Unknown";
        var snapshot = _connections.Connect(Context.ConnectionId, userId, userName, transport);

        await Clients.Caller.ReceiveConnectionInfo(snapshot);
        await Clients.All.ReceiveOnlineUsers(_connections.GetOnlineUsers());
        await Clients.Others.UserConnected(userName, Context.ConnectionId);
        _logger.LogInformation("{User} connected as {ConnectionId} over {Transport}", userName, Context.ConnectionId, transport);
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        var snapshot = _connections.Disconnect(Context.ConnectionId);
        if (snapshot is not null)
        {
            await Clients.All.ReceiveOnlineUsers(_connections.GetOnlineUsers());
            await Clients.Others.UserDisconnected(snapshot.UserName, snapshot.ConnectionId, exception?.Message);
        }

        _logger.LogInformation(exception, "Connection {ConnectionId} disconnected", Context.ConnectionId);
        await base.OnDisconnectedAsync(exception);
    }

    public async Task<int> SendMessage(SendMessageRequest request)
    {
        var content = request.Content?.Trim();
        if (string.IsNullOrWhiteSpace(content))
        {
            throw new HubException("A message cannot be empty.");
        }

        var user = await GetCurrentUserAsync();
        ChatRoom? room = null;
        if (!string.IsNullOrWhiteSpace(request.RoomName))
        {
            room = await _db.ChatRooms.SingleOrDefaultAsync(r => r.Name == request.RoomName);
            if (room is null)
            {
                throw new HubException($"Room '{request.RoomName}' does not exist. Join an existing room first.");
            }
        }

        if (request.IsPrivate)
        {
            if (string.IsNullOrWhiteSpace(request.RecipientUsername) ||
                !await _db.Users.AnyAsync(u => u.Username == request.RecipientUsername))
            {
                throw new HubException("Choose an existing recipient for a private message.");
            }
        }

        var message = new Message
        {
            UserId = user.Id,
            Content = content,
            IsBroadcast = request.IsBroadcast,
            IsPrivate = request.IsPrivate,
            RecipientUsername = request.RecipientUsername,
            RoomId = room?.Id
        };
        _db.Messages.Add(message);
        await _db.SaveChangesAsync();

        if (request.IsPrivate)
        {
            await Clients.User(request.RecipientUsername!).ReceivePrivateMessage(user.Username, content, message.CreatedAt);
            await Clients.Caller.ReceivePrivateMessage(user.Username, content, message.CreatedAt);
        }
        else if (request.IsBroadcast)
        {
            await Clients.All.ReceiveBroadcast(user.Username, content, message.CreatedAt);
        }
        else if (room is not null)
        {
            await Clients.Group(room.Name).ReceiveMessage(user.Username, content, message.CreatedAt, room.Name);
        }
        else
        {
            await Clients.All.ReceiveMessage(user.Username, content, message.CreatedAt, null);
        }

        return message.Id;
    }

    public async Task JoinRoom(string roomName)
    {
        var room = await _db.ChatRooms.SingleOrDefaultAsync(r => r.Name == roomName)
            ?? throw new HubException($"Room '{roomName}' does not exist.");

        await Groups.AddToGroupAsync(Context.ConnectionId, room.Name);
        _connections.JoinGroup(Context.ConnectionId, room.Name);
        await Clients.Caller.ReceiveRoomJoined(room.Name, _connections.GetGroupMembers(room.Name));
        await Clients.Group(room.Name).ReceiveMessage(
            "System", $"{CurrentUserName} joined {room.Name}", DateTime.UtcNow, room.Name);
        await SendConnectionInfo();
    }

    public async Task LeaveRoom(string roomName)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, roomName);
        _connections.LeaveGroup(Context.ConnectionId, roomName);
        await Clients.Caller.ReceiveRoomLeft(roomName);
        await Clients.Group(roomName).ReceiveMessage(
            "System", $"{CurrentUserName} left {roomName}", DateTime.UtcNow, roomName);
        await SendConnectionInfo();
    }

    public async Task Typing(string roomName, bool isTyping)
    {
        EnsureJoined(roomName);
        await Clients.OthersInGroup(roomName).ReceiveTypingIndicator(CurrentUserName, isTyping, roomName);
    }

    public async Task MarkAsRead(int messageId)
    {
        var message = await _db.Messages.Include(m => m.User).SingleOrDefaultAsync(m => m.Id == messageId)
            ?? throw new HubException($"Message {messageId} was not found.");
        await Clients.User(message.User!.Username).ReceiveReadReceipt(CurrentUserName, messageId.ToString());
    }

    public Task GetOnlineUsers() => Clients.Caller.ReceiveOnlineUsers(_connections.GetOnlineUsers());

    public Task GetConnectionInfo() => SendConnectionInfo();

    public async Task CreateRoom(RoomRequest request)
    {
        var name = request.Name.Trim().ToLowerInvariant();
        if (await _db.ChatRooms.AnyAsync(r => r.Name == name))
        {
            throw new HubException($"Room '{name}' already exists.");
        }

        var room = new ChatRoom { Name = name, Description = request.Description.Trim() };
        _db.ChatRooms.Add(room);
        await _db.SaveChangesAsync();
        await JoinRoom(room.Name);
    }

    /// <summary>Real server-to-client streaming: each yield becomes one SignalR stream item.</summary>
    public async IAsyncEnumerable<StreamItem> StreamNumbers(
        int count,
        int delayMilliseconds,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        if (count is < 1 or > 100 || delayMilliseconds is < 50 or > 5000)
        {
            throw new HubException("Use 1-100 items and a delay between 50-5000 ms.");
        }

        for (var i = 1; i <= count; i++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            yield return new StreamItem(i, i * 100 / count, $"Server streamed {i}", DateTime.UtcNow);
            await Task.Delay(delayMilliseconds, cancellationToken);
        }
    }

    /// <summary>
    /// Client-to-server streaming. The JavaScript client pushes values through a Subject; SignalR
    /// surfaces them here as an IAsyncEnumerable. Each value arrives as a separate StreamItem frame,
    /// and the method returns its result only after the client completes the stream.
    /// </summary>
    public async Task<int> UploadNumbers(IAsyncEnumerable<int> numbers)
    {
        var total = 0;
        var received = 0;
        await foreach (var number in numbers)
        {
            total += number;
            received++;
            await Clients.Caller.ReceiveProgress("Client upload", received * 20, $"Received {number}; running sum = {total}");
        }
        return total;
    }

    public Task<string> Ping() => Task.FromResult(DateTimeOffset.UtcNow.ToString("O"));

    public Task ThrowDemoError() => throw new HubException("This is an intentional HubException sent safely to the client.");

    private string CurrentUserName => Context.User?.Identity?.Name ?? Context.UserIdentifier ?? "unknown";

    private async Task<User> GetCurrentUserAsync() =>
        await _db.Users.SingleOrDefaultAsync(u => u.Username == CurrentUserName)
        ?? throw new HubException("The authenticated user no longer exists.");

    private void EnsureJoined(string roomName)
    {
        var snapshot = _connections.Get(Context.ConnectionId);
        if (snapshot is null || !snapshot.JoinedGroups.Contains(roomName, StringComparer.OrdinalIgnoreCase))
        {
            throw new HubException($"Join room '{roomName}' before using this operation.");
        }
    }

    private Task SendConnectionInfo()
    {
        var snapshot = _connections.Get(Context.ConnectionId)
            ?? throw new HubException("Connection metadata is unavailable.");
        return Clients.Caller.ReceiveConnectionInfo(snapshot);
    }
}
