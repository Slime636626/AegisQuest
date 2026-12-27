using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using AegisQuest.Desktop.Models;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Direct Cloud Firestore REST API client using a Firebase ID token — requires zero local backend server.
/// Reads <c>VITE_FIREBASE_PROJECT_ID</c> from environment or <c>.env.local</c>.
/// </summary>
public sealed class FirestoreRestClient
{
    private readonly HttpClient _httpClient;
    private readonly string? _projectId;

    private static readonly JsonSerializerOptions StateJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter() }
    };

    public FirestoreRestClient(HttpClient httpClient, string? projectId = null)
    {
        _httpClient = httpClient ?? throw new ArgumentNullException(nameof(httpClient));
        _projectId = ResolveProjectId(projectId);
    }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_projectId);

    /// <summary>Saves the family workspace state directly into <c>families/{familyId}</c>.</summary>
    public async Task<bool> SaveFamilyStateAsync(
        string familyId,
        string ownerUid,
        string idToken,
        FamilyWorkspaceState state,
        CancellationToken ct = default)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(familyId) || string.IsNullOrWhiteSpace(idToken))
            return false;

        var stateJson = JsonSerializer.Serialize(state, StateJsonOptions);
        var payload = new
        {
            fields = new
            {
                ownerUid = new { stringValue = ownerUid },
                familyName = new { stringValue = state.FamilyName ?? string.Empty },
                parentEmail = new { stringValue = state.ParentEmail ?? string.Empty },
                totpSecret = new { stringValue = state.TotpSecret ?? string.Empty },
                stateJson = new { stringValue = stateJson },
                updatedAtMs = new { integerValue = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString() }
            }
        };

        var url = $"https://firestore.googleapis.com/v1/projects/{Uri.EscapeDataString(_projectId!)}/databases/(default)/documents/families/{Uri.EscapeDataString(familyId)}";
        using var req = new HttpRequestMessage(HttpMethod.Patch, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", idToken);

        try
        {
            using var res = await _httpClient.SendAsync(req, ct).ConfigureAwait(false);
            return res.IsSuccessStatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return false;
        }
    }

    /// <summary>Loads <c>families/{familyId}</c> directly from Cloud Firestore.</summary>
    public async Task<FamilyWorkspaceState?> LoadFamilyStateAsync(
        string familyId,
        string idToken,
        CancellationToken ct = default)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(familyId) || string.IsNullOrWhiteSpace(idToken))
            return null;

        var url = $"https://firestore.googleapis.com/v1/projects/{Uri.EscapeDataString(_projectId!)}/databases/(default)/documents/families/{Uri.EscapeDataString(familyId)}";
        using var req = new HttpRequestMessage(HttpMethod.Get, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", idToken);

        try
        {
            using var res = await _httpClient.SendAsync(req, ct).ConfigureAwait(false);
            if (!res.IsSuccessStatusCode)
                return null;

            var body = await res.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("fields", out var fields) &&
                fields.TryGetProperty("stateJson", out var sj) &&
                sj.TryGetProperty("stringValue", out var val) &&
                val.ValueKind == JsonValueKind.String)
            {
                return JsonSerializer.Deserialize<FamilyWorkspaceState>(val.GetString()!, StateJsonOptions);
            }
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
        {
            // Offline or unavailable
        }

        return null;
    }

    /// <summary>Publishes a 6-digit pairing code to <c>pairingCodes/{code}</c>.</summary>
    public async Task<bool> PublishPairingCodeAsync(
        string code,
        string familyId,
        string ownerUid,
        string idToken,
        CancellationToken ct = default)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(idToken))
            return false;

        var normalized = code.Trim().ToUpperInvariant();
        var payload = new
        {
            fields = new
            {
                familyId = new { stringValue = familyId },
                ownerUid = new { stringValue = ownerUid },
                createdAtMs = new { integerValue = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString() }
            }
        };

        var url = $"https://firestore.googleapis.com/v1/projects/{Uri.EscapeDataString(_projectId!)}/databases/(default)/documents/pairingCodes/{Uri.EscapeDataString(normalized)}";
        using var req = new HttpRequestMessage(HttpMethod.Patch, url)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", idToken);

        try
        {
            using var res = await _httpClient.SendAsync(req, ct).ConfigureAwait(false);
            return res.IsSuccessStatusCode;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            return false;
        }
    }

    private static string? ResolveProjectId(string? explicitProjectId)
    {
        if (!string.IsNullOrWhiteSpace(explicitProjectId))
            return explicitProjectId.Trim();

        var envVal = Environment.GetEnvironmentVariable("VITE_FIREBASE_PROJECT_ID");
        if (!string.IsNullOrWhiteSpace(envVal))
            return envVal.Trim();

        var candidates = new[]
        {
            Path.Combine(AppContext.BaseDirectory, ".env.local"),
            Path.Combine(Directory.GetCurrentDirectory(), ".env.local"),
            Path.Combine(Directory.GetCurrentDirectory(), "..", "..", ".env.local"),
        };

        const string prefix = "VITE_FIREBASE_PROJECT_ID=";
        foreach (var path in candidates)
        {
            if (!File.Exists(path))
                continue;

            foreach (var rawLine in File.ReadLines(path))
            {
                var line = rawLine.Trim();
                if (line.StartsWith(prefix, StringComparison.Ordinal))
                {
                    var val = line[prefix.Length..].Trim().Trim('"', '\'');
                    if (!string.IsNullOrWhiteSpace(val))
                        return val;
                }
            }
        }

        return null;
    }
}
