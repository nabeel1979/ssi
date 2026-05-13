using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using AppBackend.Data;
using AppBackend.Models;

namespace AppBackend.Controllers;

[ApiController]
[Route("api/contacts")]
public class ContactsController(DbService db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand("SELECT Id, Email, Phone, CreatedAt FROM dbo.Contacts ORDER BY Id DESC", conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            var list = new List<Contact>();
            while (await reader.ReadAsync())
                list.Add(new Contact { Id = (int)reader["Id"], Email = (string)reader["Email"], Phone = (string)reader["Phone"], CreatedAt = (DateTime)reader["CreatedAt"] });
            return Ok(list);
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateContactRequest req)
    {
        var email = req.Email?.Trim() ?? "";
        var phone = req.Phone?.Trim() ?? "";

        if (string.IsNullOrEmpty(email)) return BadRequest(new { error = "Email is required" });
        if (!email.Contains('@')) return BadRequest(new { error = "Invalid email" });
        if (string.IsNullOrEmpty(phone)) return BadRequest(new { error = "Phone is required" });

        try
        {
            await using var conn = db.CreateConnection();
            await conn.OpenAsync();
            await using var cmd = new SqlCommand(
                "INSERT INTO dbo.Contacts (Email, Phone) OUTPUT INSERTED.Id, INSERTED.Email, INSERTED.Phone, INSERTED.CreatedAt VALUES (@email, @phone)", conn);
            cmd.Parameters.AddWithValue("@email", email);
            cmd.Parameters.AddWithValue("@phone", phone);
            await using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                var contact = new Contact { Id = (int)reader["Id"], Email = (string)reader["Email"], Phone = (string)reader["Phone"], CreatedAt = (DateTime)reader["CreatedAt"] };
                return StatusCode(201, contact);
            }
            return StatusCode(500, new { error = "Insert failed" });
        }
        catch (Exception ex) { return StatusCode(500, new { error = ex.Message }); }
    }
}
