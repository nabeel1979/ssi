namespace AppBackend.Models;

public class NewsItem
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? Summary { get; set; }
    public string? Body { get; set; }
    public List<string> Images { get; set; } = [];
    public List<string?> ImageSlots { get; set; } = [];
    public DateTime? PublishedAt { get; set; }
    public string? YoutubeUrl { get; set; }
}

public class CreateNewsRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Summary { get; set; }
    public string? Body { get; set; }
    public List<string>? Images { get; set; }
    public string? YoutubeUrl { get; set; }
}
