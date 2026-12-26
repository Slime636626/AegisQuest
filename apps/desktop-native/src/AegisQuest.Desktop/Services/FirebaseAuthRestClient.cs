using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Real Firebase Auth REST API client targeting <c>identitytoolkit.googleapis.com</c>.
/// Reads <c>VITE_FIREBASE_API_KEY</c> and <c>VITE_GOOGLE_OAUTH_CLIENT_ID</c> from environment or configuration — never hardcoded.
/// </summary>
public sealed class FirebaseAuthRestClient : IFirebaseAuthClient
{
    private const string IdentityToolkitBaseUrl = "https://identitytoolkit.googleapis.com/v1";
    private const string GoogleAuthEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";

    private readonly HttpClient _httpClient;
    private readonly string? _apiKey;
    private readonly string? _googleClientId;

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
    /// <param name="googleClientId">Optional explicit Google OAuth client ID; falls back to <c>VITE_GOOGLE_OAUTH_CLIENT_ID</c> or local <c>google-services.json</c>.</param>
    public FirebaseAuthRestClient(HttpClient httpClient, string? apiKey = null, string? googleClientId = null)
    {
        _httpClient = httpClient ?? throw new ArgumentNullException(nameof(httpClient));
        _apiKey = ResolveConfigValue(apiKey, "VITE_FIREBASE_API_KEY");
        _googleClientId = ResolveGoogleClientId(googleClientId);
    }

    /// <inheritdoc />
    public bool IsConfigured => !string.IsNullOrWhiteSpace(_apiKey);

    /// <summary>
    /// Returns true when a Google OAuth 2.0 Web Client ID is available for loopback sign-in.
    /// </summary>
    public bool IsGoogleConfigured => !string.IsNullOrWhiteSpace(_googleClientId);

    /// <inheritdoc />
    public Task<AuthResult> SignInWithEmailAsync(string email, string password, CancellationToken ct = default) =>
        SendAuthRequestAsync("accounts:signInWithPassword", email, password, ct);

    /// <inheritdoc />
    public Task<AuthResult> SignUpWithEmailAsync(string email, string password, CancellationToken ct = default) =>
        SendAuthRequestAsync("accounts:signUp", email, password, ct);

    /// <inheritdoc />
    public async Task<AuthResult> SignInWithGoogleAsync(CancellationToken ct = default)
    {
        if (!IsConfigured)
        {
            return new AuthResult(
                false,
                ErrorCode: "FIREBASE_API_KEY_MISSING",
                ErrorMessage: "Prihlásenie cez Google vyžaduje nastavený VITE_FIREBASE_API_KEY v prostredí alebo v súbore .env.local.");
        }

        if (!IsGoogleConfigured)
        {
            return new AuthResult(
                false,
                ErrorCode: "GOOGLE_CLIENT_ID_MISSING",
                ErrorMessage: "Pre prihlásenie cez Google nastavte VITE_GOOGLE_OAUTH_CLIENT_ID (v prostredí, .env.local alebo ako client_type 3 v google-services.json).");
        }

        var port = FindAvailableLoopbackPort();
        var redirectUri = $"http://127.0.0.1:{port}/callback/";
        var state = GenerateCsprngToken(16);
        var nonce = GenerateCsprngToken(16);

        var authorizeUrl =
            $"{GoogleAuthEndpoint}?client_id={Uri.EscapeDataString(_googleClientId!)}" +
            $"&redirect_uri={Uri.EscapeDataString(redirectUri)}" +
            "&response_type=id_token" +
            "&scope=openid%20email%20profile" +
            $"&state={Uri.EscapeDataString(state)}" +
            $"&nonce={Uri.EscapeDataString(nonce)}" +
            "&prompt=select_account";

        using var listener = new HttpListener();
        listener.Prefixes.Add(redirectUri);

        try
        {
            listener.Start();
            TryOpenBrowser(authorizeUrl);

            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromMinutes(2));

            // Step 1: Google redirects with #id_token=... in the URL fragment, so serve a tiny HTML page that forwards the fragment to /token.
            while (!timeoutCts.Token.IsCancellationRequested)
            {
                var getContextTask = listener.GetContextAsync();
                var completed = await Task.WhenAny(getContextTask, Task.Delay(Timeout.Infinite, timeoutCts.Token)).ConfigureAwait(false);
                if (completed != getContextTask)
                {
                    return new AuthResult(false, ErrorCode: "GOOGLE_TIMEOUT", ErrorMessage: "Prihlásenie cez Google vypršalo.");
                }

                var context = await getContextTask.ConfigureAwait(false);
                var query = context.Request.QueryString;

                var directToken = query["id_token"];
                var error = query["error"];

                if (!string.IsNullOrWhiteSpace(error))
                {
                    await WriteHtmlResponseAsync(context.Response, "Prihlásenie cez Google bolo zrušené. Môžete toto okno zavrieť.").ConfigureAwait(false);
                    return new AuthResult(false, ErrorCode: "GOOGLE_CANCELLED", ErrorMessage: "Prihlásenie cez Google bolo zrušené.");
                }

                if (!string.IsNullOrWhiteSpace(directToken))
                {
                    var returnedState = query["state"];
                    if (!string.Equals(returnedState, state, StringComparison.Ordinal))
                    {
                        await WriteHtmlResponseAsync(context.Response, "Neplatný bezpečnostný stav prihlásenia.").ConfigureAwait(false);
                        return new AuthResult(false, ErrorCode: "INVALID_OAUTH_STATE", ErrorMessage: "Neplatný bezpečnostný stav prihlásenia cez Google.");
                    }

                    await WriteHtmlResponseAsync(context.Response, "Prihlásenie úspešné! Môžete sa vrátiť do aplikácie AegisQuest.").ConfigureAwait(false);
                    return await SignInWithGoogleIdTokenAsync(directToken, ct).ConfigureAwait(false);
                }

                const string forwardScript =
                    "<!doctype html><html><body style=\"background:#141413;color:#F9F9F8;font-family:sans-serif;padding:40px\">" +
                    "<h2>AegisQuest</h2><p>Dokončujem prihlásenie cez Google…</p>" +
                    "<script>const h=window.location.hash.substring(1);if(h){window.location.replace(window.location.pathname+'?'+h);}else{document.body.innerHTML+='<p>Chýba odpoveď z Google účtu.</p>';}</script>" +
                    "</body></html>";
                await WriteHtmlResponseAsync(context.Response, forwardScript, rawHtml: true).ConfigureAwait(false);
            }

            return new AuthResult(false, ErrorCode: "GOOGLE_CANCELLED", ErrorMessage: "Prihlásenie cez Google bolo zrušené.");
        }
        catch (HttpListenerException ex)
        {
            return new AuthResult(false, ErrorCode: "LOOPBACK_ERROR", ErrorMessage: $"Nepodarilo sa spustiť miestny návrat pre Google prihlásenie: {ex.Message}");
        }
        catch (OperationCanceledException)
        {
            return new AuthResult(false, ErrorCode: "GOOGLE_TIMEOUT", ErrorMessage: "Prihlásenie cez Google bolo zrušené alebo vypršalo.");
        }
    }

    /// <inheritdoc />
    public async Task<AuthResult> SignInWithGoogleIdTokenAsync(string googleIdToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(googleIdToken))
        {
            return new AuthResult(
                false,
                ErrorCode: "INVALID_GOOGLE_TOKEN",
                ErrorMessage: "Chýba Google ID token.");
        }

        if (!IsConfigured)
        {
            return new AuthResult(
                false,
                ErrorCode: "FIREBASE_API_KEY_MISSING",
                ErrorMessage: "VITE_FIREBASE_API_KEY nie je nastavený v prostredí ani v .env.local.");
        }

        var url = $"{IdentityToolkitBaseUrl}/accounts:signInWithIdp?key={Uri.EscapeDataString(_apiKey!)}";
        var payload = new FirebaseIdpRequest(
            PostBody: $"id_token={Uri.EscapeDataString(googleIdToken.Trim())}&providerId=google.com",
            RequestUri: "http://127.0.0.1",
            ReturnIdpCredential: true,
            ReturnSecureToken: true);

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
                    ErrorMessage: "Prihlasovacia služba vrátila neúplnú odpoveď.");
            }

            var expiresSeconds = int.TryParse(parsed.ExpiresIn, out var sec) ? sec : 3600;
            var session = new AuthSession(
                LocalId: parsed.LocalId,
                Email: parsed.Email ?? string.Empty,
                IdToken: parsed.IdToken,
                RefreshToken: parsed.RefreshToken ?? string.Empty,
                ExpiresAtUtc: DateTimeOffset.UtcNow.AddSeconds(expiresSeconds));

            return new AuthResult(true, Session: session);
        }
        catch (HttpRequestException ex)
        {
            return new AuthResult(false, ErrorCode: "NETWORK_ERROR", ErrorMessage: $"Nepodarilo sa pripojiť k Firebase Auth: {ex.Message}");
        }
        catch (TaskCanceledException)
        {
            return new AuthResult(false, ErrorCode: "TIMEOUT", ErrorMessage: "Požiadavka na prihlásenie cez Google vypršala.");
        }
    }

    /// <summary>
    /// Resolves the Firebase API key from the provided override, process environment,
    /// or a local <c>.env.local</c> file if present. Never contains a hardcoded fallback key.
    /// </summary>
    public static string? ResolveApiKey(string? explicitKey = null) =>
        ResolveConfigValue(explicitKey, "VITE_FIREBASE_API_KEY");

    /// <summary>
    /// Resolves the Google OAuth Web Client ID (<c>client_type == 3</c>) from an override,
    /// <c>VITE_GOOGLE_OAUTH_CLIENT_ID</c> env / <c>.env.local</c>, or a local <c>google-services.json</c>.
    /// </summary>
    public static string? ResolveGoogleClientId(string? explicitClientId = null)
    {
        var direct = ResolveConfigValue(explicitClientId, "VITE_GOOGLE_OAUTH_CLIENT_ID");
        if (!string.IsNullOrWhiteSpace(direct))
            return direct;

        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, "google-services.json"),
            Path.Combine(Directory.GetCurrentDirectory(), "google-services.json"),
            Path.Combine(Directory.GetCurrentDirectory(), "..", "..", "agents", "android-dpc", "app", "google-services.json"),
            Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "agents", "android-dpc", "app", "google-services.json"),
        };

        foreach (var path in candidates)
        {
            if (!File.Exists(path))
                continue;

            var extracted = ParseGoogleWebClientIdFromJson(File.ReadAllText(path));
            if (!string.IsNullOrWhiteSpace(extracted))
                return extracted;
        }

        return null;
    }

    /// <summary>
    /// Extracts the OAuth Web Client ID (<c>client_type == 3</c>) from <c>google-services.json</c> content.
    /// </summary>
    public static string? ParseGoogleWebClientIdFromJson(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("client", out var clients) || clients.ValueKind != JsonValueKind.Array)
                return null;

            foreach (var client in clients.EnumerateArray())
            {
                if (!client.TryGetProperty("oauth_client", out var oauthClients) || oauthClients.ValueKind != JsonValueKind.Array)
                    continue;

                foreach (var oauth in oauthClients.EnumerateArray())
                {
                    if (oauth.TryGetProperty("client_type", out var ctEl) && ctEl.TryGetInt32(out var type) && type == 3 &&
                        oauth.TryGetProperty("client_id", out var idEl) && idEl.ValueKind == JsonValueKind.String)
                    {
                        var id = idEl.GetString();
                        if (!string.IsNullOrWhiteSpace(id))
                            return id.Trim();
                    }
                }
            }
        }
        catch (JsonException)
        {
            // Ignore malformed JSON
        }

        return null;
    }

    private static string? ResolveConfigValue(string? explicitValue, string keyName)
    {
        if (!string.IsNullOrWhiteSpace(explicitValue))
            return explicitValue.Trim();

        var envVal = Environment.GetEnvironmentVariable(keyName);
        if (!string.IsNullOrWhiteSpace(envVal))
            return envVal.Trim();

        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, ".env.local"),
            Path.Combine(Directory.GetCurrentDirectory(), ".env.local"),
            Path.Combine(Directory.GetCurrentDirectory(), "..", "..", ".env.local"),
        };

        var prefix = $"{keyName}=";
        foreach (var path in candidates)
        {
            if (!File.Exists(path))
                continue;

            foreach (var rawLine in File.ReadLines(path))
            {
                var line = rawLine.Trim();
                if (line.Length == 0 || line.StartsWith('#'))
                    continue;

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

    private static int FindAvailableLoopbackPort()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        var port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }

    private static string GenerateCsprngToken(int byteCount)
    {
        var bytes = new byte[byteCount];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    private static void TryOpenBrowser(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        }
        catch
        {
            if (OperatingSystem.IsLinux())
                Process.Start("xdg-open", url);
        }
    }

    private static async Task WriteHtmlResponseAsync(HttpListenerResponse response, string message, bool rawHtml = false)
    {
        var html = rawHtml
            ? message
            : $"<!doctype html><html><body style=\"background:#141413;color:#F9F9F8;font-family:sans-serif;padding:40px\"><h2>AegisQuest</h2><p>{WebUtility.HtmlEncode(message)}</p></body></html>";
        var buffer = Encoding.UTF8.GetBytes(html);
        response.ContentType = "text/html; charset=utf-8";
        response.ContentLength64 = buffer.Length;
        await response.OutputStream.WriteAsync(buffer).ConfigureAwait(false);
        response.Close();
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
        "INVALID_IDP_RESPONSE" => "Google token je neplatný alebo vypršal.",
        _ => $"Prihlásenie zlyhalo ({code})."
    };

    private sealed record FirebaseAuthRequest(
        [property: JsonPropertyName("email")] string Email,
        [property: JsonPropertyName("password")] string Password,
        [property: JsonPropertyName("returnSecureToken")] bool ReturnSecureToken);

    private sealed record FirebaseIdpRequest(
        [property: JsonPropertyName("postBody")] string PostBody,
        [property: JsonPropertyName("requestUri")] string RequestUri,
        [property: JsonPropertyName("returnIdpCredential")] bool ReturnIdpCredential,
        [property: JsonPropertyName("returnSecureToken")] bool ReturnSecureToken);

    private sealed record FirebaseAuthResponse(
        [property: JsonPropertyName("localId")] string? LocalId,
        [property: JsonPropertyName("email")] string? Email,
        [property: JsonPropertyName("idToken")] string? IdToken,
        [property: JsonPropertyName("refreshToken")] string? RefreshToken,
        [property: JsonPropertyName("expiresIn")] string? ExpiresIn);
}
