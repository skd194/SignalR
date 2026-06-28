using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Backend.Hubs;

[Authorize]
public class NotificationHub : Hub<INotificationClient>
{
    private readonly SignalRContext _context;
    private readonly ILogger<NotificationHub> _logger;

    public NotificationHub(SignalRContext context, ILogger<NotificationHub> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task BroadcastNotification(NotificationRequest request)
    {
        var notification = new Notification
        {
            Title = request.Title,
            Message = request.Message,
            Category = request.Category,
            UserId = 0
        };

        _context.Notifications.Add(notification);
        await _context.SaveChangesAsync();

        await Clients.All.ReceiveNotification(request.Title, request.Message, request.Category ?? "info");
    }

    public async Task SendPersonalNotification(string userName, NotificationRequest request)
    {
        var notification = new Notification
        {
            Title = request.Title,
            Message = request.Message,
            Category = request.Category,
            UserId = 0
        };

        _context.Notifications.Add(notification);
        await _context.SaveChangesAsync();

        await Clients.User(userName).ReceiveNotification(request.Title, request.Message, request.Category ?? "info");
    }

    public async Task SendScheduledNotification(string userName, NotificationRequest request)
    {
        await Clients.User(userName).ReceiveScheduledNotification(request.Title, request.Message, request.Category ?? "info");
    }

    public async Task SendProgressUpdate(ProgressUpdateRequest request)
    {
        await Clients.Caller.ReceiveProgress(request.Title, request.PercentComplete, request.Message);
    }

    public async Task StreamProgress(int totalSteps)
    {
        for (var i = 1; i <= totalSteps; i++)
        {
            await Clients.Caller.ReceiveProgress("Background progress", i * 100 / totalSteps, $"Step {i}/{totalSteps}");
            await Task.Delay(500);
        }
    }
}
