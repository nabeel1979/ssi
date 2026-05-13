namespace AppBackend.Models;

public class Contact
{
    public int Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class CreateContactRequest
{
    public string? Email { get; set; }
    public string? Phone { get; set; }
}
