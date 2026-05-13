using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using AppBackend.Data;
using AppBackend.Models;

namespace AppBackend.Controllers;

[ApiController]
[Route("api/news")]
public class NewsController(DbService db, IWebHostEnvironment env) : ControllerBase
{
    private static readonly string[] AllowedImageMimes = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"];

    private string NewsUploadPath => Path.Combine(env.ContentRootPath, "uploads", "news");

    private const string SelectCols = "Id, Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5, PublishedAt, YoutubeUrl";

    private async Task<(string? path, string? error)> SaveUploadedFile(IFormFile file, int idx)
    {
        if (file.Length > 10 * 1024 * 1024) return (null, $"image{idx} exceeds 10MB");
        if (!AllowedImageMimes.Contains(file.ContentType)) return (null, "Images only");
        var ext = Path.GetExtension(file.FileName);
        var safeExt = !string.IsNullOrEmpty(ext) && ext.Length <= 8 && System.Text.RegularExpressions.Regex.IsMatch(ext, @"^\.[a-zA-Z0-9]+$") ? ext : ".img";
        var fileName = $"{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}-{Guid.NewGuid().ToString("N")[..8]}{safeExt}";
        Directory.CreateDirectory(NewsUploadPath);
        var filePath = Path.Combine(NewsUploadPath, fileName);
        await using var stream = System.IO.File.Create(filePath);
        await file.CopyToAsync(stream);
        return ($"/uploads/news/{fileName}", null);
    }

    private async Task<(List<string?> paths, IActionResult? error)> ResolveSlots(
        IFormFile?[] files, string?[] manualPaths, bool sanitizePaths)
    {
        var paths = new List<string?>();
        for (int i = 0; i < 5; i++)
        {
            var file = files[i];
            if (file != null && file.Length > 0)
            {
                var (path, err) = await SaveUploadedFile(file, i + 1);
                if (err != null) return ([], BadRequest(new { error = err }));
                paths.Add(path);
            }
            else
            {
                var manual = manualPaths[i]?.Trim();
                if (string.IsNullOrEmpty(manual)) { paths.Add(null); continue; }
                paths.Add(sanitizePaths ? DbService.SanitizeImagePath(manual) : manual);
            }
        }
        return (paths, null);
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                $"SELECT {SelectCols} FROM dbo.News ORDER BY PublishedAt DESC, Id DESC", conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            var list = new List<NewsItem>();
            while (await reader.ReadAsync()) list.Add(DbService.MapNewsRow(reader));
            return Ok(list);
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        if (id < 1) return BadRequest(new { error = "Invalid id" });
        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                $"SELECT TOP (1) {SelectCols} FROM dbo.News WHERE Id = @id", conn);
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync()) return NotFound(new { error = "Not found" });
            return Ok(DbService.MapNewsRow(reader));
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpPost]
    [RequestSizeLimit(60 * 1024 * 1024)]
    public async Task<IActionResult> Create(
        [FromForm] string title,
        [FromForm] string? summary, [FromForm] string? body,
        [FromForm] string? youtubeUrl,
        IFormFile? image1, IFormFile? image2, IFormFile? image3, IFormFile? image4, IFormFile? image5,
        [FromForm] string? path1, [FromForm] string? path2, [FromForm] string? path3,
        [FromForm] string? path4, [FromForm] string? path5)
    {
        var t = title?.Trim() ?? "";
        if (string.IsNullOrEmpty(t)) return BadRequest(new { error = "Title is required" });

        var (paths, slotError) = await ResolveSlots(
            [image1, image2, image3, image4, image5],
            [path1, path2, path3, path4, path5],
            sanitizePaths: true);
        if (slotError != null) return slotError;

        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(@"
                INSERT INTO dbo.News (Title, Summary, Body, ImageUrl1, ImageUrl2, ImageUrl3, ImageUrl4, ImageUrl5, YoutubeUrl)
                VALUES (@title, @summary, @body, @img1, @img2, @img3, @img4, @img5, @youtube);
                SELECT " + SelectCols + " FROM dbo.News WHERE Id = CAST(SCOPE_IDENTITY() AS INT);", conn);

            cmd.Parameters.AddWithValue("@title", t);
            cmd.Parameters.AddWithValue("@summary", string.IsNullOrWhiteSpace(summary) ? (object)DBNull.Value : summary.Trim());
            cmd.Parameters.AddWithValue("@body", string.IsNullOrWhiteSpace(body) ? (object)DBNull.Value : body.Trim());
            cmd.Parameters.AddWithValue("@youtube", string.IsNullOrWhiteSpace(youtubeUrl) ? (object)DBNull.Value : youtubeUrl.Trim());
            for (int i = 0; i < 5; i++)
                cmd.Parameters.AddWithValue($"@img{i + 1}", (object?)paths[i] ?? DBNull.Value);

            await using var reader = await cmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync()) return StatusCode(500, new { error = "Insert succeeded but no row returned" });
            return StatusCode(201, DbService.MapNewsRow(reader));
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpPut("{id:int}")]
    [RequestSizeLimit(60 * 1024 * 1024)]
    public async Task<IActionResult> Update(
        int id,
        [FromForm] string title,
        [FromForm] string? summary, [FromForm] string? body,
        [FromForm] string? youtubeUrl,
        IFormFile? image1, IFormFile? image2, IFormFile? image3, IFormFile? image4, IFormFile? image5,
        [FromForm] string? path1, [FromForm] string? path2, [FromForm] string? path3,
        [FromForm] string? path4, [FromForm] string? path5)
    {
        if (id < 1) return BadRequest(new { error = "Invalid id" });
        var t = title?.Trim() ?? "";
        if (string.IsNullOrEmpty(t)) return BadRequest(new { error = "Title is required" });

        var (paths, slotError) = await ResolveSlots(
            [image1, image2, image3, image4, image5],
            [path1, path2, path3, path4, path5],
            sanitizePaths: false);
        if (slotError != null) return slotError;

        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var checkCmd = new SqlCommand("SELECT COUNT(1) FROM dbo.News WHERE Id = @id", conn);
            checkCmd.Parameters.AddWithValue("@id", id);
            if ((int)(await checkCmd.ExecuteScalarAsync() ?? 0) == 0) return NotFound(new { error = "Not found" });

            await using var cmd = new SqlCommand(@"
                UPDATE dbo.News SET
                    Title=@title, Summary=@summary, Body=@body,
                    ImageUrl1=@img1, ImageUrl2=@img2, ImageUrl3=@img3, ImageUrl4=@img4, ImageUrl5=@img5,
                    YoutubeUrl=@youtube
                WHERE Id=@id;
                SELECT " + SelectCols + " FROM dbo.News WHERE Id=@id;", conn);

            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@title", t);
            cmd.Parameters.AddWithValue("@summary", string.IsNullOrWhiteSpace(summary) ? (object)DBNull.Value : summary.Trim());
            cmd.Parameters.AddWithValue("@body", string.IsNullOrWhiteSpace(body) ? (object)DBNull.Value : body.Trim());
            cmd.Parameters.AddWithValue("@youtube", string.IsNullOrWhiteSpace(youtubeUrl) ? (object)DBNull.Value : youtubeUrl.Trim());
            for (int i = 0; i < 5; i++)
                cmd.Parameters.AddWithValue($"@img{i + 1}", (object?)paths[i] ?? DBNull.Value);

            await using var reader = await cmd.ExecuteReaderAsync();
            if (!await reader.ReadAsync()) return StatusCode(500, new { error = "Update failed" });
            return Ok(DbService.MapNewsRow(reader));
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (id < 1) return BadRequest(new { error = "Invalid id" });
        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand("DELETE FROM dbo.News WHERE Id = @id", conn);
            cmd.Parameters.AddWithValue("@id", id);
            var rows = await cmd.ExecuteNonQueryAsync();
            if (rows == 0) return NotFound(new { error = "Not found" });
            return NoContent();
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }
}
