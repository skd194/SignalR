using System.ComponentModel.DataAnnotations;

namespace Backend.Models;

public class Message
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }

    public int? RoomId { get; set; }
    public ChatRoom? Room { get; set; }

    [Required]
    [MaxLength(1000)]
    public string Content { get; set; } = string.Empty;

    public bool IsBroadcast { get; set; }
    public bool IsPrivate { get; set; }
    public string? RecipientUsername { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
