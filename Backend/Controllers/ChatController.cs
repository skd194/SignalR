using Backend.Data;
using Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Backend.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ChatController : ControllerBase
{
    private readonly SignalRContext _context;

    public ChatController(SignalRContext context)
    {
        _context = context;
    }

    [HttpGet("messages")]
    public async Task<ActionResult<IEnumerable<Message>>> GetMessages()
    {
        return await _context.Messages
            .Include(m => m.User)
            .OrderByDescending(m => m.CreatedAt)
            .Take(50)
            .ToListAsync();
    }

    [HttpGet("rooms")]
    public async Task<ActionResult<IEnumerable<ChatRoom>>> GetRooms()
    {
        return await _context.ChatRooms.OrderBy(r => r.Name).ToListAsync();
    }

    [HttpGet("notifications")]
    public async Task<ActionResult<IEnumerable<Notification>>> GetNotifications()
    {
        return await _context.Notifications.OrderByDescending(n => n.CreatedAt).Take(20).ToListAsync();
    }
}
