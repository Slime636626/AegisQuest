using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.Json;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Loopback HTTP client for the local Windows/Linux AegisQuest enforcement daemon
/// (<c>127.0.0.1:47891</c>) authenticated via CSPRNG bearer token.
/// </summary>
public sealed class LocalAgentBridgeClient : ILocalAgentBridgeClient
{
    /// <summary>Default loopback bridge URL matching the Linux/Windows enforcement daemons.</summary>
    public const string DefaultBaseUrl = "http://127.0.0.1:47891";

    private readonly HttpClient _httpClient;
    private readonly string _bearerToken;

    /// <summary>
    /// Initializes a new instance of <see cref="LocalAgentBridgeClient"/>.
    /// Strictly enforces loopback-only communication.
    /// </summary>
    /// <param name="httpClient">HTTP client used for loopback calls.</param>
    /// <param name="baseUrl">Loopback endpoint URL (defaults to <c>http://127.0.0.1:47891</c>).</param>
    /// <param name="bearerToken">Optional pre-shared bearer token; falls back to env or a CSPRNG token.</param>
    public LocalAgentBridgeClient(
        HttpClient httpClient,
        string? baseUrl = null,
        string? bearerToken = null)
    {
        _httpClient = httpClient ?? throw new ArgumentNullException(nameof(httpClient));

        var resolvedUrl = string.IsNullOrWhiteSpace(baseUrl) ? DefaultBaseUrl : baseUrl.TrimEnd('/');
        if (!IsLoopbackUrl(resolvedUrl))
        {
            throw new ArgumentException($"Local agent bridge must use a loopback address only, got: {resolvedUrl}", nameof(baseUrl));
        }

        BaseUrl = resolvedUrl;
        _bearerToken = ResolveBearerToken(bearerToken);
    }

    /// <inheritdoc />
    public string BaseUrl { get; }

    /// <inheritdoc />
    public bool HasBearerToken => !string.IsNullOrWhiteSpace(_bearerToken);

    /// <summary>
    /// Generates a cryptographically strong 256-bit base64url bearer token.
    /// </summary>
    public static string GenerateCsprngBearerToken()
    {
        Span<byte> bytes = stackalloc byte[32];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    /// <inheritdoc />
    public Task<AgentBridgeStatus> CheckHealthAsync(CancellationToken ct = default) =>
        SendGetAsync("/health", ct);

    /// <inheritdoc />
    public Task<AgentBridgeStatus> GetStatusAsync(CancellationToken ct = default) =>
        SendGetAsync("/status", ct);

    private async Task<AgentBridgeStatus> SendGetAsync(string route, CancellationToken ct)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, $"{BaseUrl}{route}");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _bearerToken);

            using var response = await _httpClient.SendAsync(request, ct).ConfigureAwait(false);
            var body = await response.Content.ReadAsStringAsync(ct).ConfigureAwait(false);

            if (!response.IsSuccessStatusCode)
            {
                return new AgentBridgeStatus(
                    IsReachable: true,
                    IsEnforced: false,
                    Message: response.StatusCode == System.Net.HttpStatusCode.Unauthorized
                        ? "Chránený prístup k miestnej službe potrebuje párovací kód."
                        : $"Miestna služba vrátila stav {(int)response.StatusCode}.",
                    CheckedAtUtc: DateTimeOffset.UtcNow);
            }

            var enforced = true;
            int? uid = null;
            try
            {
                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.TryGetProperty("enforced", out var enforcedEl) &&
                    enforcedEl.ValueKind is JsonValueKind.True or JsonValueKind.False)
                {
                    enforced = enforcedEl.GetBoolean();
                }

                if (doc.RootElement.TryGetProperty("uid", out var uidEl) &&
                    uidEl.TryGetInt32(out var parsedUid))
                {
                    uid = parsedUid;
                }
            }
            catch (JsonException)
            {
                // Ignore non-JSON body while reporting reachable status
            }

            return new AgentBridgeStatus(
                IsReachable: true,
                IsEnforced: enforced,
                Message: enforced ? "Ochrana zariadenia je aktívna." : "Ochrana zariadenia je pozastavená.",
                Uid: uid,
                CheckedAtUtc: DateTimeOffset.UtcNow);
        }
        catch (HttpRequestException)
        {
            return new AgentBridgeStatus(
                IsReachable: false,
                IsEnforced: false,
                Message: "Služba ochrany momentálne nebeží.",
                CheckedAtUtc: DateTimeOffset.UtcNow);
        }
        catch (TaskCanceledException)
        {
            return new AgentBridgeStatus(
                IsReachable: false,
                IsEnforced: false,
                Message: "Kontrola ochrany vypršala.",
                CheckedAtUtc: DateTimeOffset.UtcNow);
        }
    }

    private static string ResolveBearerToken(string? explicitToken)
    {
        if (!string.IsNullOrWhiteSpace(explicitToken))
            return explicitToken.Trim();

        var envToken = Environment.GetEnvironmentVariable("AEGIS_BRIDGE_TOKEN");
        if (!string.IsNullOrWhiteSpace(envToken))
            return envToken.Trim();

        return GenerateCsprngBearerToken();
    }

    private static bool IsLoopbackUrl(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
        (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps) &&
        (uri.IsLoopback || string.Equals(uri.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase) ||
         string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase));
}
