using Backend.Data;
using Backend.Extensions;
using Backend.Hubs;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSignalRLearningServices(builder.Configuration);
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddOpenApi();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var context = scope.ServiceProvider.GetRequiredService<SignalRContext>();
    context.Database.EnsureCreated();
    if (!context.ChatRooms.Any())
    {
        context.ChatRooms.AddRange(
            new Backend.Models.ChatRoom { Name = "general", Description = "General discussion" },
            new Backend.Models.ChatRoom { Name = "signalr", Description = "SignalR deep dive" });
        context.SaveChanges();
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// NOTE: HTTPS redirection is intentionally omitted. The Vite dev server proxies /api and /hubs
// to http://localhost:5000; a 307 redirect to HTTPS would break that proxy (and the WebSocket
// upgrade). For this learning sample we serve plain HTTP locally.
app.UseCors("Frontend");
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
app.MapHub<NotificationHub>("/hubs/notifications");

app.Run();
