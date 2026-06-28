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
        services.AddHostedService<SignalRDemoService>();

        services.AddSignalR(options =>
        {
            // SignalR negotiates a transport first, then upgrades the connection.
            options.EnableDetailedErrors = true;
            options.KeepAliveInterval = TimeSpan.FromSeconds(15);
            options.ClientTimeoutInterval = TimeSpan.FromSeconds(40);
        })
        .AddMessagePackProtocol();

        services.AddAuthorization();
        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(configuration["Jwt:Key"] ?? "signalr-learning-sample-secret-key-123456")),
                    ValidateIssuer = false,
                    ValidateAudience = false,
                    ValidateLifetime = true
                };
            });

        services.AddCors(options =>
        {
            options.AddPolicy("Frontend", policy =>
            {
                policy.AllowAnyHeader().AllowAnyMethod().AllowCredentials().SetIsOriginAllowed(_ => true);
            });
        });

        return services;
    }
}
