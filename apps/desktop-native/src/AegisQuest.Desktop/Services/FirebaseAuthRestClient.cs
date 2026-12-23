using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Real Firebase Auth REST API client targeting <c>identitytoolkit.googleapis.com</c>.
/// Reads <c>VITE_FIREBASE_API_KEY</c> from environment or configuration — never hardcoded.
/// </summary>
public sealed class FirebaseAuthRestClient : IFirebaseAuthClient
{
    private const string IdentityToolkitBaseUrl = "https://identitytoolkit.googleapis.com/v1";
    private readonly HttpClient _httpClient;
    private readonly string? _apiKey;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    /// <summary>
    /// Initializes a new instance of <see cref="FirebaseAuthRestClient"/>.
    /// </summary>
    /// <param name="httpClient">HTTP client used for Firebase REST requests.</param>
    /// <param name="apiKey">Optional explicit API key; falls back to <c>VITE_FIREBASE_API_KEY</c>.</param>
    public FirebaseAuthRestClient(HttpClient httpClient, string? apiKey = null)
    {
        _httpClient = httpClient ?? throw new ArgumentNullException(nameof(httpClient));
        _apiKey = ResolveApiKey(apiKey);
    }

    /// <inheritdoc />
    public bool IsConfigured => !string.IsNullOrWhiteSpace(_apiKey);

    /// <inheritdoc />
    public Task<AuthResult> SignInWithEmailAsync(string email, string password, CancellationToken ct = default) =>
        SendAuthRequestAsync("accounts:signInWithPassword", email, password, ct);

    /// <inheritdoc />
    public Task<AuthResult> SignUpWithEmailAsync(string email, string password, CancellationToken ct = default) =>
        SendAuthRequestAsync("accounts:signUp", email, password, ct);

    /// <summary>
    /// Resolves the Firebase API key from the provided override, process environment,
    /// or a local <c>.env.local</c> file if present. Never contains a hardcoded fallback key.
    /// </summary>
    public static string? ResolveApiKey(string? explicitKey = null)
    {
        if (!string.IsNullOrWhiteSpace(explicitKey))
            return explicitKey.Trim();

        var envKey = Environment.GetEnvironmentVariable("VITE_FIREBASE_API_KEY");
        if (!string.IsNullOrWhiteSpace(envKey))
            return envKey.Trim();

        // Check a few relative locations for .env.local during local desktop runs
        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, ".env.local"),
            Path.Combine(Directory.GetCurrentDirectory(), ".env.local"),
            Path.Combine(Directory.GetCurrentDirectory(), "..", "..", ".env.local"),
        };

        foreach (var path in candidates)
        {
            if (!File.Exists(path))
                continue;

            foreach (var rawLine in File.ReadLines(path))
            {
                var line = rawLine.Trim();
                if (line.Length == 0 || line.StartsWith('#'))
                    continue;

                const string prefix = "VITE_FIREBASE_API_KEY=";
                if (line.StartsWith(prefix, StringComparison.Ordinal))
                {
                    var value = line[prefix.Length..].Trim().Trim('"', '\'');
                    if (!string.IsNullOrWhiteSpace(value))
                        return value;
                }
            }
        }

        return null;
    }

    private async Task<AuthResult> SendAuthRequestAsync(
        string action,
        string email,
        string password,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
        {
            return new AuthResult(false, ErrorCode: "INVALID_EMAIL", ErrorMessage: "Please enter a valid email address.");
        }

        if (string.IsNullOrWhiteSpace(password) || password.Length < 6)
        {
            return new AuthResult(false, ErrorCode: "WEAK_PASSWORD", ErrorMessage: "Password must be at least 6 characters.");
        }

        if (!IsConfigured)
        {
            return new AuthResult(
                false,
                ErrorCode: "FIREBASE_API_KEY_MISSING",
                ErrorMessage: "VITE_FIREBASE_API_KEY is not configured in the environment or .env.local.");
        }

        var url = $"{IdentityToolkitBaseUrl}/{action}?key={Uri.EscapeDataString(_apiKey!)}";
        var payload = new FirebaseAuthRequest(email.Trim(), password, ReturnSecureToken: true);

        try
        {
            using var response = await _httpClient.PostAsJsonAsync(url, payload, JsonOptions, ct).ConfigureAwait(false);
            var body = await response.Content.ReadAsStringAsync(ct).ConfigureAwait(false);

            if (!response.IsSuccessStatusCode)
            {
                var errorCode = ParseFirebaseErrorCode(body);
                return new AuthResult(
                    false,
                    ErrorCode: errorCode,
                    ErrorMessage: MapFriendlyErrorMessage(errorCode));
            }

            var parsed = JsonSerializer.Deserialize<FirebaseAuthResponse>(body, JsonOptions);
            if (parsed is null || string.IsNullOrWhiteSpace(parsed.IdToken) || string.IsNullOrWhiteSpace(parsed.LocalId))
            {
                return new AuthResult(
                    false,
                    ErrorCode: "INVALID_RESPONSE",
                    ErrorMessage: "Authentication service returned an incomplete response.");
            }

            var expiresSeconds = int.TryParse(parsed.ExpiresIn, out var sec) ? sec : 3600;
            var session = new AuthSession(
                LocalId: parsed.LocalId,
                Email: parsed.Email ?? email.Trim(),
                IdToken: parsed.IdToken,
                RefreshToken: parsed.RefreshToken ?? string.Empty,
                ExpiresAtUtc: DateTimeOffset.UtcNow.AddSeconds(expiresSeconds));

            return new AuthResult(true, Session: session);
        }
        catch (HttpRequestException ex)
        {
            return new AuthResult(false, ErrorCode: "NETWORK_ERROR", ErrorMessage: $"Could not reach Firebase Auth: {ex.Message}");
        }
        catch (TaskCanceledException)
        {
            return new AuthResult(false, ErrorCode: "TIMEOUT", ErrorMessage: "Authentication request timed out.");
        }
    }

    private static string ParseFirebaseErrorCode(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.TryGetProperty("error", out var errorObj) &&
                errorObj.TryGetProperty("message", out var msgEl) &&
                msgEl.ValueKind == JsonValueKind.String)
            {
                return msgEl.GetString() ?? "AUTH_FAILED";
            }
        }
        catch (JsonException)
        {
            // Ignore malformed error payloads and return generic code
        }

        return "AUTH_FAILED";
    }

    private static string MapFriendlyErrorMessage(string code) => code switch
    {
        "EMAIL_NOT_FOUND" or "INVALID_PASSWORD" or "INVALID_LOGIN_CREDENTIALS" => "Nesprávny e-mail alebo heslo.",
        "EMAIL_EXISTS" => "Účet s týmto e-mailom už existuje.",
        "USER_DISABLED" => "Tento účet je zablokovaný.",
        "TOO_MANY_ATTEMPTS_TRY_LATER" => "Príliš veľa pokusov. Skúste to neskôr.",
        _ => $"Prihlásenie zlyhalo ({code})."
    };

    private sealed record FirebaseAuthRequest(
        [property: JsonPropertyName("email")] string Email,
        [property: JsonPropertyName("password")] string Password,
        [property: JsonPropertyName("returnSecureToken")] bool ReturnSecureToken);

    private sealed record FirebaseAuthResponse(
        [property: JsonPropertyName("localId")] string? LocalId,
        [property: JsonPropertyName("email")] string? Email,
        [property: JsonPropertyName("idToken")] string? IdToken,
        [property: JsonPropertyName("refreshToken")] string? RefreshToken,
        [property: JsonPropertyName("expiresIn")] string? ExpiresIn);
}
