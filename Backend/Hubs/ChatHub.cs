using System.Collections.Concurrent;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Backend.Hubs;

[Authorize]
public class ChatHub : Hub<IChatClient>
{
    private static readonly ConcurrentDictionary<string, string> ConnectionUsers = new();
    private static readonly ConcurrentDictionary<string, string> ConnectionRooms = new();
    public static readonly ConcurrentDictionary<string, string> ConnectedUserIds = new();

    private readonly SignalRContext _context;
    private readonly ILogger<ChatHub> _logger;

    public ChatHub(SignalRContext context, ILogger<ChatHub> logger)
    {
        _context = context;
        _logger = logger;
    }

    public override async Task OnConnectedAsync()
    {
        // The connection lifetime is tracked here so the UI can inspect the active transport and identity.
        var userId = Context.UserIdentifier ?? Context.ConnectionId;
        var userName = Context.User?.Identity?.Name ?? "anonymous";
        ConnectedUserIds[Context.ConnectionId] = userId;
        ConnectionUsers[Context.ConnectionId] = userName;
        await Groups.AddToGroupAsync(Context.ConnectionId, "online");
        await Clients.All.ReceiveOnlineUsers(ConnectedUserIds.Values.Distinct().ToArray());
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        ConnectedUserIds.TryRemove(Context.ConnectionId, out _);
        ConnectionUsers.TryRemove(Context.ConnectionId, out _);
        ConnectionRooms.TryRemove(Context.ConnectionId, out _);
        await Clients.All.ReceiveOnlineUsers(ConnectedUserIds.Values.Distinct().ToArray());
        await base.OnDisconnectedAsync(exception);
    }

    public async Task SendMessage(SendMessageRequest request)
    {
        var currentUserName = Context.User?.Identity?.Name;
        var user = await _context.Users.SingleOrDefaultAsync(u => u.Username == currentUserName);
        if (user is null)
        {
            await Clients.Caller.ReceiveError("User could not be resolved.");
            return;
        }

        var message = new Message
        {
            UserId = user.Id,
            Content = request.Content,
            IsBroadcast = request.IsBroadcast,
            IsPrivate = request.IsPrivate,
            RecipientUsername = request.RecipientUsername,
            RoomId = await ResolveRoomIdAsync(request.RoomName)
        };

        _context.Messages.Add(message);
        await _context.SaveChangesAsync();

        if (request.IsPrivate && !string.IsNullOrWhiteSpace(request.RecipientUsername))
        {
            await Clients.User(request.RecipientUsername).ReceivePrivateMessage(user.Username, request.Content, message.CreatedAt);
            await Clients.Caller.ReceivePrivateMessage(user.Username, request.Content, message.CreatedAt);
        }
        else if (request.IsBroadcast)
        {
            await Clients.All.ReceiveBroadcast(user.Username, request.Content, message.CreatedAt);
        }
        else
        {
            if (message.RoomId is not null)
            {
                await Clients.Group(await GetRoomNameAsync(message.RoomId.Value)).ReceiveMessage(user.Username, request.Content, message.CreatedAt, request.RoomName);
            }
            else
            {
                await Clients.All.ReceiveMessage(user.Username, request.Content, message.CreatedAt, null);
            }
        }
    }

    public async Task JoinRoom(string roomName)
    {
        var room = await _context.ChatRooms.SingleOrDefaultAsync(r => r.Name == roomName);
        if (room is null)
        {
            await Clients.Caller.ReceiveError($"Room '{roomName}' does not exist.");
            return;
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, roomName);
        ConnectionRooms[Context.ConnectionId] = roomName;
        var members = await _context.Users.Select(u => u.Username).ToArrayAsync();
        await Clients.Caller.ReceiveRoomJoined(roomName, members);
        await Clients.Group(roomName).ReceiveMessage("System", $"{Context.User?.Identity?.Name} joined {roomName}", DateTime.UtcNow, roomName);
    }

    public async Task LeaveRoom(string roomName)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, roomName);
        ConnectionRooms.TryRemove(Context.ConnectionId, out _);
        await Clients.Caller.ReceiveRoomLeft(roomName);
    }

    public async Task Typing(string roomName, bool isTyping)
    {
        await Clients.Group(roomName).ReceiveTypingIndicator(Context.User?.Identity?.Name ?? "someone", isTyping, roomName);
    }

    public async Task MarkAsRead(string messageId)
    {
        await Clients.Caller.ReceiveReadReceipt(Context.User?.Identity?.Name ?? "system", messageId);
    }

    public async Task GetOnlineUsers()
    {
        await Clients.Caller.ReceiveOnlineUsers(ConnectedUserIds.Values.Distinct().ToArray());
    }

    public async Task CreateRoom(RoomRequest request)
    {
        var room = new ChatRoom { Name = request.Name, Description = request.Description };
        _context.ChatRooms.Add(room);
        await _context.SaveChangesAsync();
        await Clients.Caller.ReceiveRoomJoined(room.Name, Array.Empty<string>());
    }

    public async Task StreamNumbers(int count)
    {
        for (var i = 1; i <= count; i++)
        {
            await Clients.Caller.ReceiveProgress("Streaming numbers", i * 100 / count, $"{i}/{count}");
            await Task.Delay(200);
        }
    }

    public async IAsyncEnumerable<int> UploadNumbers(IAsyncEnumerable<int> numbers, [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var total = 0;
        await foreach (var number in numbers.WithCancellation(cancellationToken))
        {
            total += number;
            yield return total;
        }
    }

    private async Task<int?> ResolveRoomIdAsync(string? roomName)
    {
        if (string.IsNullOrWhiteSpace(roomName))
        {
            return null;
        }

        var room = await _context.ChatRooms.SingleOrDefaultAsync(r => r.Name == roomName);
        return room?.Id;
    }

    private async Task<string> GetRoomNameAsync(int roomId)
    {
        var room = await _context.ChatRooms.SingleOrDefaultAsync(r => r.Id == roomId);
        return room?.Name ?? "general";
    }
}
