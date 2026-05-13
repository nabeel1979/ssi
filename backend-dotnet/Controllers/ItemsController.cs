using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using AppBackend.Data;
using AppBackend.Models;

namespace AppBackend.Controllers;

[ApiController]
[Route("api/items")]
public class ItemsController(DbService db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand("SELECT Id, Name, CreatedAt FROM dbo.Items ORDER BY Id DESC", conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            var items = new List<Item>();
            while (await reader.ReadAsync())
                items.Add(new Item { Id = (int)reader["Id"], Name = (string)reader["Name"], CreatedAt = (DateTime)reader["CreatedAt"] });
            return Ok(items);
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateItemRequest req)
    {
        var name = req.Name?.Trim() ?? "";
        if (string.IsNullOrEmpty(name))
            return BadRequest(new { error = "Name is required" });

        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                "INSERT INTO dbo.Items (Name) OUTPUT INSERTED.Id, INSERTED.Name, INSERTED.CreatedAt VALUES (@name)", conn);
            cmd.Parameters.AddWithValue("@name", name);
            await using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                var item = new Item { Id = (int)reader["Id"], Name = (string)reader["Name"], CreatedAt = (DateTime)reader["CreatedAt"] };
                return StatusCode(201, item);
            }
            return StatusCode(500, new { error = "Insert failed" });
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }
}
