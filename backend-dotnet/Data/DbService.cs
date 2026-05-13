using Microsoft.Data.SqlClient;
using AppBackend.Models;

namespace AppBackend.Data;

public class DbService(IConfiguration config)
{
    private string BuildConnectionString()
    {
        var server = config["DB_SERVER"] ?? "localhost";
        var database = config["DB_DATABASE"] ?? "AppDb";
        var portStr = config["DB_PORT"];
        var encrypt = config["DB_ENCRYPT"] != "false";
        var trustCert = config["DB_TRUST_CERT"] == "true";
        var windowsAuth = config["DB_WINDOWS_AUTH"] == "true";

        var dataSource = !string.IsNullOrWhiteSpace(portStr) && int.TryParse(portStr, out var port)
            ? $"{server},{port}"
            : server;

        var builder = new SqlConnectionStringBuilder
        {
            DataSource = dataSource,
            InitialCatalog = database,
            Encrypt = encrypt,
            TrustServerCertificate = trustCert,
        };

        if (windowsAuth)
        {
            builder.IntegratedSecurity = true;
        }
        else
        {
            var user = config["DB_USER"]
                ?? Environment.GetEnvironmentVariable("DB_USER")
                ?? throw new InvalidOperationException("DB_USER is required (set in appsettings.json or environment variable)");
            var password = config["DB_PASSWORD"]
                ?? Environment.GetEnvironmentVariable("DB_PASSWORD")
                ?? throw new InvalidOperationException("DB_PASSWORD is required (set in appsettings.json or environment variable)");
            builder.UserID = user;
            builder.Password = password;
        }

        return builder.ConnectionString;
    }

    public SqlConnection CreateConnection() => new(BuildConnectionString());

    public async Task<bool> TestConnectionAsync()
    {
        await using var conn = CreateConnection();
        await conn.OpenAsync();
        await using var cmd = new SqlCommand("SELECT 1", conn);
        await cmd.ExecuteScalarAsync();
        return true;
    }

    public static NewsItem MapNewsRow(SqlDataReader r)
    {
        var slots = new List<string?>();
        for (int i = 1; i <= 5; i++)
        {
            var col = $"ImageUrl{i}";
            var val = r[col] as string;
            slots.Add(string.IsNullOrWhiteSpace(val) ? null : val.Trim());
        }
        return new NewsItem
        {
            Id = (int)r["Id"],
            Title = (string)r["Title"],
            Summary = r["Summary"] as string,
            Body = r["Body"] as string,
            ImageSlots = slots,
            Images = slots.Where(s => s != null).Select(s => s!).ToList(),
            PublishedAt = r["PublishedAt"] as DateTime?,
            YoutubeUrl = r["YoutubeUrl"] as string,
        };
    }

    public static string? SanitizeImagePath(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var raw = input.Trim().Replace('\\', '/').TrimEnd('/');
        if (!raw.StartsWith('/')) raw = '/' + raw;
        const string prefix = "/uploads/news/";
        if (!raw.StartsWith(prefix)) return null;
        var baseName = Path.GetFileName(raw);
        if (string.IsNullOrEmpty(baseName) || baseName.Contains("..") || baseName.Length > 220) return null;
        return $"{prefix}{baseName}";
    }
}
