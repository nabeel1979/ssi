using Microsoft.AspNetCore.Mvc;
using AppBackend.Data;

namespace AppBackend.Controllers;

[ApiController]
[Route("api/health")]
public class HealthController(DbService db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        try
        {
            await db.TestConnectionAsync();
            return Ok(new { status = "ok", database = "connected" });
        }
        catch (Exception ex)
        {
            return StatusCode(503, new { status = "degraded", database = "disconnected", message = ex.Message });
        }
    }
}
