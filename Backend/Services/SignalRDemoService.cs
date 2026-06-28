using Backend.Data;
using Backend.Hubs;
using Backend.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Backend.Services;

public class SignalRDemoService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IHubContext<ChatHub, IChatClient> _chatHubContext;
    private readonly IHubContext<NotificationHub, INotificationClient> _notificationHubContext;
    private readonly ILogger<SignalRDemoService> _logger;

    public SignalRDemoService(
        IServiceScopeFactory scopeFactory,
        IHubContext<ChatHub, IChatClient> chatHubContext,
        IHubContext<NotificationHub, INotificationClient> notificationHubContext,
        ILogger<SignalRDemoService> logger)
    {
        _scopeFactory = scopeFactory;
        _chatHubContext = chatHubContext;
        _notificationHubContext = notificationHubContext;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);

            using var scope = _scopeFactory.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<SignalRContext>();

            var connectedCount = ChatHub.ConnectedUserIds.Count;
            var serverTime = DateTimeOffset.UtcNow.ToString("R");

            // IHubContext allows a hosted service to broadcast through SignalR without touching a hub instance directly.
            await _chatHubContext.Clients.All.ReceiveServerTime(serverTime, connectedCount);
            await _notificationHubContext.Clients.All.ReceiveNotification(
                "System",
                $"Server heartbeat at {serverTime}",
                "info");

            _logger.LogInformation("Broadcasted server heartbeat to {Count} connected clients", connectedCount);
        }
    }
}
