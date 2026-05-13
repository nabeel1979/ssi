using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using AppBackend.Data;
using AppBackend.Models;

namespace AppBackend.Controllers;

[ApiController]
[Route("api/users")]
[Authorize(Roles = "admin")]
public class UsersController(DbService db) : ControllerBase
{
    private static UserItem MapRow(SqlDataReader r) => new()
    {
        Id = (int)r["Id"],
        Username = (string)r["Username"],
        FullName = r["FullName"] as string,
        Role = (string)r["Role"],
        CreatedAt = (DateTime)r["CreatedAt"],
        IsActive = (bool)r["IsActive"],
    };

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        await using var conn = db.CreateConnection();
        await conn.OpenAsync();
        await using var cmd = new SqlCommand(
            "SELECT Id, Username, FullName, Role, CreatedAt, IsActive FROM dbo.Users ORDER BY Id DESC",
            conn);
        await using var r = await cmd.ExecuteReaderAsync();
        var list = new List<UserItem>();
        while (await r.ReadAsync()) list.Add(MapRow(r));
        return Ok(list);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateUserRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "اسم المستخدم وكلمة المرور مطلوبان" });

        var hash = BCrypt.Net.BCrypt.HashPassword(req.Password);
        var role = req.Role is "admin" or "editor" ? req.Role : "editor";

        await using var conn = db.CreateConnection();
        await conn.OpenAsync();
        await using var cmd = new SqlCommand(@"
            INSERT INTO dbo.Users (Username, PasswordHash, FullName, Role)
            VALUES (@u, @h, @fn, @r);
            SELECT Id, Username, FullName, Role, CreatedAt, IsActive FROM dbo.Users WHERE Id=CAST(SCOPE_IDENTITY() AS INT);",
            conn);
        cmd.Parameters.AddWithValue("@u", req.Username.Trim());
        cmd.Parameters.AddWithValue("@h", hash);
        cmd.Parameters.AddWithValue("@fn", string.IsNullOrWhiteSpace(req.FullName) ? (object)DBNull.Value : req.FullName.Trim());
        cmd.Parameters.AddWithValue("@r", role);

        try
        {
            await using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync()) return StatusCode(500, new { error = "فشل إنشاء المستخدم" });
            return Ok(MapRow(r));
        }
        catch (SqlException ex) when (ex.Number == 2627)
        {
            return Conflict(new { error = "اسم المستخدم مستخدم بالفعل" });
        }
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateUserRequest req)
    {
        await using var conn = db.CreateConnection();
        await conn.OpenAsync();

        var sets = new List<string>();
        var cmd = new SqlCommand("", conn);

        if (!string.IsNullOrWhiteSpace(req.FullName))
        { sets.Add("FullName=@fn"); cmd.Parameters.AddWithValue("@fn", req.FullName.Trim()); }
        else if (req.FullName != null)
        { sets.Add("FullName=NULL"); }

        if (req.Role is "admin" or "editor")
        { sets.Add("Role=@r"); cmd.Parameters.AddWithValue("@r", req.Role); }

        if (req.IsActive.HasValue)
        { sets.Add("IsActive=@a"); cmd.Parameters.AddWithValue("@a", req.IsActive.Value); }

        if (!string.IsNullOrWhiteSpace(req.Password))
        {
            var hash = BCrypt.Net.BCrypt.HashPassword(req.Password);
            sets.Add("PasswordHash=@h");
            cmd.Parameters.AddWithValue("@h", hash);
        }

        if (sets.Count == 0) return BadRequest(new { error = "لا توجد بيانات للتحديث" });

        cmd.Parameters.AddWithValue("@id", id);
        cmd.CommandText = $@"
            UPDATE dbo.Users SET {string.Join(", ", sets)} WHERE Id=@id;
            SELECT Id, Username, FullName, Role, CreatedAt, IsActive FROM dbo.Users WHERE Id=@id;";

        await using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync()) return NotFound(new { error = "المستخدم غير موجود" });
        return Ok(MapRow(r));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var subClaim = User.FindFirst(System.IdentityModel.Tokens.Jwt.JwtRegisteredClaimNames.Sub)?.Value
            ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "0";
        var currentUserId = int.TryParse(subClaim, out var parsedId) ? parsedId : 0;

        if (currentUserId == id)
            return BadRequest(new { error = "لا يمكنك حذف حسابك الخاص" });

        await using var conn = db.CreateConnection();
        await conn.OpenAsync();
        await using var cmd = new SqlCommand("DELETE FROM dbo.Users WHERE Id=@id", conn);
        cmd.Parameters.AddWithValue("@id", id);
        var rows = await cmd.ExecuteNonQueryAsync();
        if (rows == 0) return NotFound(new { error = "المستخدم غير موجود" });
        return Ok(new { message = "تم حذف المستخدم" });
    }
}
