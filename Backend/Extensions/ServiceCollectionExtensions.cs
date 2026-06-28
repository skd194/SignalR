using Backend.Data;
using Backend.Hubs;
using Backend.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Text;

namespace Backend.Extensions;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddSignalRLearningServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddDbContext<SignalRContext>(options => options.UseSqlite(configuration.GetConnectionString("DefaultConnection") ?? "Data Source=signalr-learning.db"));
        services.AddScoped<JwtService>();
        services.AddSingleton<ConnectionTracker>();
        services.AddHostedService<SignalRDemoService>();

        services.AddSignalR(options =>
        {
            // SignalR negotiates a transport first, then upgrades the connection.
            options.EnableDetailedErrors = true;
            options.KeepAliveInterval = TimeSpan.FromSeconds(15);
            options.ClientTimeoutInterval = TimeSpan.FromSeconds(40);
            options.MaximumReceiveMessageSize = 64 * 1024;
        })
        // Registering MessagePack ALONGSIDE the default JSON protocol. The server now supports both;
        // each client picks one during the handshake. Our JS client uses JSON, but a client that
        // adds the msgpack protocol would negotiate the compact binary format instead.
        .AddMessagePackProtocol();

        services.AddAuthorization();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(configuration["Jwt:Key"] ?? "signalr-learning-sample-secret-key-123456")),
                    ValidateIssuer = true,
                    ValidIssuer = configuration["Jwt:Issuer"] ?? "SignalRLearning.Backend",
                    ValidateAudience = true,
                    ValidAudience = configuration["Jwt:Audience"] ?? "SignalRLearning.Frontend",
                    ValidateLifetime = true
                };
                options.Events = new JwtBearerEvents
                {
                    OnMessageReceived = context =>
                    {
                        // Browsers cannot add an Authorization header to WebSocket/EventSource handshakes.
                        // SignalR therefore sends the token as access_token for hub requests only.
                        var token = context.Request.Query["access_token"];
                        var path = context.HttpContext.Request.Path;
                        if (!string.IsNullOrEmpty(token) && path.StartsWithSegments("/hubs"))
                        {
                            context.Token = token;
                        }
                        return Task.CompletedTask;
                    }
                };
            });

        services.AddCors(options =>
        {
            options.AddPolicy("Frontend", policy =>
            {
                policy.WithOrigins("http://localhost:5173", "https://localhost:5173")
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .AllowCredentials();
            });
        });

        return services;
    }
}
