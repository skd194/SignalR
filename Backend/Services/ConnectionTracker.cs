using System.Collections.Concurrent;
using Backend.DTOs;

namespace Backend.Services;

/// <summary>
/// Keeps demo-friendly connection metadata outside hub instances. Hub instances are transient,
/// so connection state must live in a separate singleton service.
/// </summary>
public sealed class ConnectionTracker
{
    private sealed record TrackedConnection(
        string ConnectionId,
        string UserId,
        string UserName,
        DateTime ConnectedAt,
        string Transport,
        ConcurrentDictionary<string, byte> Groups);

    private readonly ConcurrentDictionary<string, TrackedConnection> _connections = new();

    public ConnectionSnapshot Connect(string connectionId, string userId, string userName, string transport)
    {
        var connection = new TrackedConnection(
            connectionId,
            userId,
            userName,
            DateTime.UtcNow,
            transport,
            new ConcurrentDictionary<string, byte>(StringComparer.OrdinalIgnoreCase));
        _connections[connectionId] = connection;
        return ToSnapshot(connection);
    }

    public ConnectionSnapshot? Disconnect(string connectionId)
        => _connections.TryRemove(connectionId, out var connection) ? ToSnapshot(connection) : null;

    public void JoinGroup(string connectionId, string groupName)
    {
        if (_connections.TryGetValue(connectionId, out var connection))
        {
            connection.Groups[groupName] = 0;
        }
    }

    public void LeaveGroup(string connectionId, string groupName)
    {
        if (_connections.TryGetValue(connectionId, out var connection))
        {
            connection.Groups.TryRemove(groupName, out _);
        }
    }

    public ConnectionSnapshot? Get(string connectionId)
        => _connections.TryGetValue(connectionId, out var connection) ? ToSnapshot(connection) : null;

    public ConnectionSnapshot[] GetAll() => _connections.Values.Select(ToSnapshot).ToArray();

    public string[] GetOnlineUsers() => _connections.Values
        .Select(connection => connection.UserName)
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .OrderBy(name => name)
        .ToArray();

    public string[] GetGroupMembers(string groupName) => _connections.Values
        .Where(connection => connection.Groups.ContainsKey(groupName))
        .Select(connection => connection.UserName)
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .OrderBy(name => name)
        .ToArray();

    public int ConnectionCount => _connections.Count;

    private static ConnectionSnapshot ToSnapshot(TrackedConnection connection) => new(
        connection.ConnectionId,
        connection.UserId,
        connection.UserName,
        connection.ConnectedAt,
        connection.Transport,
        connection.Groups.Keys.OrderBy(group => group).ToArray());
}
