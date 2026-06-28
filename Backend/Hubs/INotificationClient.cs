namespace Backend.Hubs;

public interface INotificationClient
{
    Task ReceiveNotification(string title, string message, string category);
    Task ReceiveProgress(string title, int percentComplete, string? message);
    Task ReceiveScheduledNotification(string title, string message, string category);
}
