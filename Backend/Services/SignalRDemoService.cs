using Backend.Hubs;
using Microsoft.AspNetCore.SignalR;

namespace Backend.Services;

public class SignalRDemoService : BackgroundService
{
    private readonly ConnectionTracker _connections;
    private readonly IHubContext<ChatHub, IChatClient> _chatHubContext;
    private readonly IHubContext<NotificationHub, INotificationClient> _notificationHubContext;
    private readonly ILogger<SignalRDemoService> _logger;

    public SignalRDemoService(
        ConnectionTracker connections,
        IHubContext<ChatHub, IChatClient> chatHubContext,
        IHubContext<NotificationHub, INotificationClient> notificationHubContext,
        ILogger<SignalRDemoService> logger)
    {
        _connections = connections;
        _chatHubContext = chatHubContext;
        _notificationHubContext = notificationHubContext;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);

            var connectedCount = _connections.ConnectionCount;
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
