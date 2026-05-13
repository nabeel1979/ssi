using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using AppBackend.Data;
using AppBackend.Models;

namespace AppBackend.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController(DbService db, IConfiguration config) : ControllerBase
{
    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "اسم المستخدم وكلمة المرور مطلوبان" });

        await using var conn = db.CreateConnection();
        await conn.OpenAsync();

        await using var cmd = new SqlCommand(
            "SELECT Id, Username, PasswordHash, FullName, Role, IsActive FROM dbo.Users WHERE Username=@u",
            conn);
        cmd.Parameters.AddWithValue("@u", req.Username.Trim());

        await using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync())
            return Unauthorized(new { error = "بيانات الدخول غير صحيحة" });

        var hash = (string)r["PasswordHash"];
        var isActive = (bool)r["IsActive"];

        if (!isActive)
            return Unauthorized(new { error = "الحساب معطّل، تواصل مع المسؤول" });

        if (!BCrypt.Net.BCrypt.Verify(req.Password, hash))
            return Unauthorized(new { error = "بيانات الدخول غير صحيحة" });

        var user = new UserItem
        {
            Id = (int)r["Id"],
            Username = (string)r["Username"],
            FullName = r["FullName"] as string,
            Role = (string)r["Role"],
            IsActive = isActive,
        };

        var token = GenerateToken(user, config);
        return Ok(new LoginResponse { Token = token, User = user });
    }

    [HttpPost("logout")]
    public IActionResult Logout() => Ok(new { message = "تم تسجيل الخروج" });

    public static string GenerateToken(UserItem user, IConfiguration config)
    {
        var secret = config["JWT_SECRET"] ?? "change-this-secret-key-min-32-chars!!";
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.UniqueName, user.Username),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim("fullName", user.FullName ?? ""),
        };

        var tokenObj = new JwtSecurityToken(
            issuer: "AppBackend",
            audience: "AppFrontend",
            claims: claims,
            expires: DateTime.UtcNow.AddHours(12),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(tokenObj);
    }
}
