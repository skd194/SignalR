using System.Runtime.CompilerServices;
using Backend.Data;
using Backend.DTOs;
using Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Backend.Hubs;

/// <summary>
/// A second hub keeps notification operations separate from chat and demonstrates that one
/// browser can maintain multiple independent SignalR connections.
/// </summary>
[Authorize]
public sealed class NotificationHub : Hub<INotificationClient>
{
    private readonly SignalRContext _db;

    public NotificationHub(SignalRContext db) => _db = db;

    public async Task BroadcastNotification(NotificationRequest request)
    {
        var sender = await GetUserAsync(CurrentUserName);
        await SaveNotification(request, sender.Id);
        await Clients.All.ReceiveNotification(request.Title, request.Message, request.Category ?? "info");
    }

    public async Task SendPersonalNotification(string userName, NotificationRequest request)
    {
        var recipient = await GetUserAsync(userName);
        await SaveNotification(request, recipient.Id);
        await Clients.User(recipient.Username).ReceiveNotification(request.Title, request.Message, request.Category ?? "personal");
    }

    /// <summary>A short in-connection delay for learning purposes, not a durable production scheduler.</summary>
    public async Task SendScheduledNotification(ScheduledNotificationRequest request)
    {
        if (request.DelaySeconds is < 1 or > 30)
        {
            throw new HubException("The demo schedule delay must be between 1 and 30 seconds.");
        }

        var recipient = await GetUserAsync(request.UserName);
        await Task.Delay(TimeSpan.FromSeconds(request.DelaySeconds), Context.ConnectionAborted);
        await SaveNotification(request.Notification, recipient.Id);
        await Clients.User(recipient.Username).ReceiveScheduledNotification(
            request.Notification.Title,
            request.Notification.Message,
            request.Notification.Category ?? "scheduled");
    }

    public Task SendProgressUpdate(ProgressUpdateRequest request)
    {
        var percent = Math.Clamp(request.PercentComplete, 0, 100);
        return Clients.Caller.ReceiveProgress(request.Title, percent, request.Message);
    }

    public async IAsyncEnumerable<StreamItem> StreamProgress(
        int totalSteps,
        int delayMilliseconds,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        if (totalSteps is < 1 or > 100 || delayMilliseconds is < 50 or > 5000)
        {
            throw new HubException("Use 1-100 steps and a delay between 50-5000 ms.");
        }

        for (var i = 1; i <= totalSteps; i++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            yield return new StreamItem(i, i * 100 / totalSteps, $"Notification step {i}/{totalSteps}", DateTime.UtcNow);
            await Task.Delay(delayMilliseconds, cancellationToken);
        }
    }

    private string CurrentUserName => Context.User?.Identity?.Name ?? Context.UserIdentifier ?? "unknown";

    private async Task<User> GetUserAsync(string userName) =>
        await _db.Users.SingleOrDefaultAsync(u => u.Username == userName)
        ?? throw new HubException($"User '{userName}' was not found.");

    private async Task SaveNotification(NotificationRequest request, int userId)
    {
        _db.Notifications.Add(new Notification
        {
            Title = request.Title.Trim(),
            Message = request.Message.Trim(),
            Category = request.Category,
            UserId = userId
        });
        await _db.SaveChangesAsync();
    }
}
