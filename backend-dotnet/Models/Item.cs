namespace AppBackend.Models;

public class Item
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}

public class CreateItemRequest
{
    public string? Name { get; set; }
}
