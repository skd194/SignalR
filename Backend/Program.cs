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

app.UseCors("Frontend");
app.UseAuthentication();
app.UseAuthorization();
// The sample is intended for local development, so the API stays reachable over HTTP.
app.UseHttpsRedirection();

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
app.MapHub<NotificationHub>("/hubs/notifications");

app.Run();
