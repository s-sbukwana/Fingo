using System.Text.Json;
using Microsoft.Data.SqlClient;

var builder = WebApplication.CreateBuilder(args);

// Enable Sessions (just like PHP session_start())
builder.Services.AddDistributedMemoryCache();
builder.Services.AddSession(options =>
{
    options.IdleTimeout = TimeSpan.FromHours(2);
    options.Cookie.HttpOnly = true;
    options.Cookie.IsEssential = true;
});

var app = builder.Build();

app.UseDefaultFiles(); // Serves index.html automatically at /
app.UseStaticFiles();  // Serves HTML, CSS, JS from wwwroot/
app.UseSession();

const string connString = "Server=db83063.databaseasp.net;Database=db83063;User Id=db83063;Password=S?w8@2Ty7i!Q;TrustServerCertificate=True;";

// Handle POST /auth.php
app.MapPost("/auth.php", async (HttpContext ctx) =>
{
    try
    {
        using var doc = await JsonDocument.ParseAsync(ctx.Request.Body);
        var root = doc.RootElement;
        string action = root.TryGetProperty("action", out var actEl) ? actEl.GetString() ?? "" : "";

        // 1. Check active session
        if (action == "check_session")
        {
            bool loggedIn = ctx.Session.GetInt32("user_id").HasValue;
            return Results.Json(new { loggedIn });
        }

        using var conn = new SqlConnection(connString);
        await conn.OpenAsync();

        // 2. Handle Sign Up
        if (action == "signup")
        {
            string fullName = root.TryGetProperty("full_name", out var fn) ? (fn.GetString() ?? "").Trim() : "";
            string email = root.TryGetProperty("email", out var em) ? (em.GetString() ?? "").Trim() : "";
            string phoneRaw = root.TryGetProperty("phone", out var ph) ? (ph.GetString() ?? "").Trim() : "";
            string password = root.TryGetProperty("password", out var pw) ? (pw.GetString() ?? "") : "";

            if (string.IsNullOrEmpty(fullName) || string.IsNullOrEmpty(email) || string.IsNullOrEmpty(phoneRaw) || string.IsNullOrEmpty(password))
            {
                return Results.Json(new { success = false, message = "All fields are required." });
            }

            // Check if email already exists
            using (var checkCmd = new SqlCommand("SELECT id FROM users WHERE email = @email", conn))
            {
                checkCmd.Parameters.AddWithValue("@email", email);
                var exists = await checkCmd.ExecuteScalarAsync();
                if (exists != null)
                {
                    return Results.Json(new { success = false, message = "Email is already registered." });
                }
            }

            // Hash password using BCrypt (compatible with PHP password_hash)
            string hash = BCrypt.Net.BCrypt.HashPassword(password);
            int.TryParse(phoneRaw, out int phoneInt);

            using (var insertCmd = new SqlCommand(
                "INSERT INTO users (full_name, email, phone, password_hash, role, created_at) OUTPUT INSERTED.id VALUES (@name, @email, @phone, @hash, 'passenger', GETDATE())", conn))
            {
                insertCmd.Parameters.AddWithValue("@name", fullName);
                insertCmd.Parameters.AddWithValue("@email", email);
                insertCmd.Parameters.AddWithValue("@phone", phoneInt == 0 ? DBNull.Value : phoneInt);
                insertCmd.Parameters.AddWithValue("@hash", hash);

                int newId = Convert.ToInt32(await insertCmd.ExecuteScalarAsync());
                ctx.Session.SetInt32("user_id", newId);
                ctx.Session.SetString("role", "passenger");
            }

            return Results.Json(new { success = true, message = "Account created! Redirecting..." });
        }

        // 3. Handle Log In
        if (action == "login")
        {
            string email = root.TryGetProperty("email", out var em) ? (em.GetString() ?? "").Trim() : "";
            string password = root.TryGetProperty("password", out var pw) ? (pw.GetString() ?? "") : "";

            using var cmd = new SqlCommand("SELECT id, password_hash, role FROM users WHERE email = @email", conn);
            cmd.Parameters.AddWithValue("@email", email);

            using var reader = await cmd.ExecuteReaderAsync();
            if (await reader.ReadAsync())
            {
                int id = reader.GetInt32(0);
                string storedHash = reader.GetString(1);
                string role = reader.IsDBNull(2) ? "passenger" : reader.GetString(2);

                // BCrypt.Verify works directly with PHP's $2y$10$ hashes!
                if (BCrypt.Net.BCrypt.Verify(password, storedHash))
                {
                    ctx.Session.SetInt32("user_id", id);
                    ctx.Session.SetString("role", role);
                    return Results.Json(new { success = true });
                }
            }

            return Results.Json(new { success = false, message = "Invalid email or password." });
        }

        return Results.Json(new { success = false, message = "Invalid action received." });
    }
    catch (Exception ex)
    {
        return Results.Json(new { success = false, message = "Server error: " + ex.Message });
    }
});

app.Run();
