using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace AegisQuest.Windows.Core;

/// <summary>
/// Signed policy envelope returned by the AegisQuest backend and verified with ES256.
/// </summary>
/// <param name="SnapshotJson">Raw JSON text of the policy snapshot object.</param>
/// <param name="SignatureB64Url">Base64url-encoded ES256 signature over the canonical JSON snapshot.</param>
/// <param name="KeyId">Optional server signing key identifier.</param>
public sealed record SignedPolicyEnvelope(
    string SnapshotJson,
    string SignatureB64Url,
    string? KeyId = null);

/// <summary>
/// Request payload sent to <c>POST /api/devices/enroll</c>.
/// </summary>
public sealed record DeviceEnrollmentRequest(
    string EnrollmentCode,
    string DeviceName,
    string Platform = "windows",
    string? OsVersion = null,
    string? AgentVersion = null);

/// <summary>
/// Result of attempting to enroll a Windows device with the AegisQuest backend.
/// </summary>
public sealed record DeviceEnrollmentResult(
    bool Succeeded,
    string? DeviceId = null,
    string? DeviceToken = null,
    string? ServerPublicKeyPem = null,
    string? KeyId = null,
    SignedPolicyEnvelope? SignedPolicy = null,
    bool SignatureVerified = false,
    string? ErrorMessage = null);

/// <summary>
/// Result of fetching and verifying a signed <c>PolicySnapshot</c> from the backend.
/// </summary>
public sealed record PolicySyncResult(
    bool Succeeded,
    SignedPolicyEnvelope? SignedPolicy = null,
    bool SignatureVerified = false,
    string? ErrorMessage = null);

/// <summary>
/// Tamper or anti-bypass event reported by the Windows service during sync.
/// </summary>
public sealed record DeviceTamperEvent(
    string EventType,
    string Details,
    DateTimeOffset OccurredAtUtc,
    string Severity = "high");

/// <summary>
/// Optional location telemetry ping included during sync.
/// </summary>
public sealed record DeviceLocationPing(
    double Latitude,
    double Longitude,
    double? AccuracyMeters = null,
    DateTimeOffset? CapturedAtUtc = null);

/// <summary>
/// Request payload sent to <c>POST /api/devices/{id}/sync</c>.
/// </summary>
public sealed record DeviceSyncRequest(
    string DeviceId,
    IReadOnlyList<OfflineUsageDelta> UsageDeltas,
    IReadOnlyList<DeviceTamperEvent>? TamperEvents = null,
    DeviceLocationPing? LocationPing = null,
    long LocalSequenceNumber = 0);

/// <summary>
/// Result of reconciling offline usage deltas and tamper events with the backend.
/// </summary>
public sealed record DeviceSyncResult(
    bool Succeeded,
    long? RemainingGlobalSec = null,
    long? RemainingCategorySec = null,
    IReadOnlyList<string>? Alerts = null,
    SignedPolicyEnvelope? SignedPolicy = null,
    bool SignatureVerified = false,
    string? ErrorMessage = null);

/// <summary>
/// Contract for communicating with the AegisQuest backend API over HTTP with ES256 policy verification.
/// </summary>
public interface IBackendSyncClient
{
    /// <summary>
    /// Exchanges a one-time enrollment code for a device token, server public key, and signed policy snapshot.
    /// </summary>
    Task<DeviceEnrollmentResult> EnrollAsync(
        DeviceEnrollmentRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Fetches a freshly signed <c>PolicySnapshot</c> and verifies its ES256 signature.
    /// </summary>
    Task<PolicySyncResult> FetchSignedPolicyAsync(
        string deviceId,
        string deviceToken,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Uploads offline usage deltas and tamper events, returning updated pool balances and verified policy.
    /// </summary>
    Task<DeviceSyncResult> SyncOfflineLedgerAsync(
        DeviceSyncRequest request,
        string deviceToken,
        CancellationToken cancellationToken = default);
}

/// <summary>
/// Live HTTP client for AegisQuest device enrollment, ES256-verified policy sync, and offline ledger reconciliation.
/// </summary>
public sealed class BackendSyncClient : IBackendSyncClient
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly HttpClient _httpClient;
    private readonly Es256Verifier _verifier;
    private readonly Uri _baseUri;

    /// <summary>
    /// Initializes a new instance of <see cref="BackendSyncClient"/>.
    /// </summary>
    /// <param name="httpClient">Configured HTTP client instance.</param>
    /// <param name="verifier">ES256 verifier holding trusted server public keys.</param>
    /// <param name="baseUrl">Base URL of the AegisQuest backend (e.g. <c>http://localhost:4000</c>).</param>
    public BackendSyncClient(HttpClient httpClient, Es256Verifier verifier, string baseUrl)
    {
        ArgumentNullException.ThrowIfNull(httpClient);
        ArgumentNullException.ThrowIfNull(verifier);
        ArgumentException.ThrowIfNullOrWhiteSpace(baseUrl);

        if (!Uri.TryCreate(baseUrl.TrimEnd('/') + "/", UriKind.Absolute, out var parsedUri) ||
            (parsedUri.Scheme != Uri.UriSchemeHttp && parsedUri.Scheme != Uri.UriSchemeHttps))
        {
            throw new ArgumentException($"Invalid backend URL: '{baseUrl}'.", nameof(baseUrl));
        }

        _httpClient = httpClient;
        _verifier = verifier;
        _baseUri = parsedUri;
    }

    /// <inheritdoc />
    public async Task<DeviceEnrollmentResult> EnrollAsync(
        DeviceEnrollmentRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentException.ThrowIfNullOrWhiteSpace(request.EnrollmentCode);
        ArgumentException.ThrowIfNullOrWhiteSpace(request.DeviceName);

        var endpoint = new Uri(_baseUri, "api/devices/enroll");
        using var message = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = JsonContent.Create(new
            {
                code = request.EnrollmentCode,
                enrollmentCode = request.EnrollmentCode,
                deviceName = request.DeviceName,
                platform = request.Platform,
                osVersion = request.OsVersion ?? Environment.OSVersion.VersionString,
                agentVersion = request.AgentVersion ?? "1.0.0"
            }, options: JsonOptions)
        };

        try
        {
            using var response = await _httpClient.SendAsync(message, cancellationToken).ConfigureAwait(false);
            string body = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);

            if (!response.IsSuccessStatusCode)
            {
                return new DeviceEnrollmentResult(
                    Succeeded: false,
                    ErrorMessage: $"Enrollment failed with HTTP {(int)response.StatusCode}: {body}");
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            string? deviceId = TryGetString(root, "deviceId")
                ?? TryGetNestedString(root, "device", "id");
            string? deviceToken = TryGetString(root, "deviceToken")
                ?? TryGetString(root, "token");
            string? serverPubKeyPem = TryGetString(root, "serverPublicKeyPem")
                ?? TryGetString(root, "publicKeyPem");
            string? keyId = TryGetString(root, "keyId") ?? "server-primary";

            if (!string.IsNullOrWhiteSpace(serverPubKeyPem))
            {
                _verifier.RegisterTrustedPublicKeyPem(keyId, serverPubKeyPem);
            }

            var envelope = TryExtractPolicyEnvelope(root);
            bool signatureVerified = envelope is not null && VerifyEnvelope(envelope);

            return new DeviceEnrollmentResult(
                Succeeded: true,
                DeviceId: deviceId,
                DeviceToken: deviceToken,
                ServerPublicKeyPem: serverPubKeyPem,
                KeyId: keyId,
                SignedPolicy: envelope,
                SignatureVerified: signatureVerified);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or FormatException)
        {
            return new DeviceEnrollmentResult(Succeeded: false, ErrorMessage: ex.Message);
        }
    }

    /// <inheritdoc />
    public async Task<PolicySyncResult> FetchSignedPolicyAsync(
        string deviceId,
        string deviceToken,
        CancellationToken cancellationToken = default)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(deviceId);
        ArgumentException.ThrowIfNullOrWhiteSpace(deviceToken);

        var endpoint = new Uri(_baseUri, $"api/devices/{Uri.EscapeDataString(deviceId)}/policy");
        using var message = new HttpRequestMessage(HttpMethod.Get, endpoint);
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", deviceToken);

        try
        {
            using var response = await _httpClient.SendAsync(message, cancellationToken).ConfigureAwait(false);
            string body = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);

            if (!response.IsSuccessStatusCode)
            {
                return new PolicySyncResult(
                    Succeeded: false,
                    ErrorMessage: $"Policy fetch failed with HTTP {(int)response.StatusCode}: {body}");
            }

            using var doc = JsonDocument.Parse(body);
            var envelope = TryExtractPolicyEnvelope(doc.RootElement);
            if (envelope is null)
            {
                return new PolicySyncResult(
                    Succeeded: false,
                    ErrorMessage: "Response did not contain a signed policy snapshot and signature.");
            }

            bool verified = VerifyEnvelope(envelope);
            return new PolicySyncResult(
                Succeeded: verified,
                SignedPolicy: envelope,
                SignatureVerified: verified,
                ErrorMessage: verified ? null : "ES256 signature verification failed for policy snapshot.");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or FormatException)
        {
            return new PolicySyncResult(Succeeded: false, ErrorMessage: ex.Message);
        }
    }

    /// <inheritdoc />
    public async Task<DeviceSyncResult> SyncOfflineLedgerAsync(
        DeviceSyncRequest request,
        string deviceToken,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentException.ThrowIfNullOrWhiteSpace(request.DeviceId);
        ArgumentException.ThrowIfNullOrWhiteSpace(deviceToken);

        var endpoint = new Uri(_baseUri, $"api/devices/{Uri.EscapeDataString(request.DeviceId)}/sync");
        using var message = new HttpRequestMessage(HttpMethod.Post, endpoint)
        {
            Content = new StringContent(JsonSerializer.Serialize(request, JsonOptions), Encoding.UTF8, "application/json")
        };
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", deviceToken);

        try
        {
            using var response = await _httpClient.SendAsync(message, cancellationToken).ConfigureAwait(false);
            string body = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);

            if (!response.IsSuccessStatusCode)
            {
                return new DeviceSyncResult(
                    Succeeded: false,
                    ErrorMessage: $"Device sync failed with HTTP {(int)response.StatusCode}: {body}");
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            var envelope = TryExtractPolicyEnvelope(root);
            bool signatureVerified = envelope is null || VerifyEnvelope(envelope);

            if (envelope is not null && !signatureVerified)
            {
                return new DeviceSyncResult(
                    Succeeded: false,
                    SignedPolicy: envelope,
                    SignatureVerified: false,
                    ErrorMessage: "ES256 signature verification failed for updated policy snapshot.");
            }

            long? remainingGlobal = TryGetInt64(root, "remainingGlobalSec");
            long? remainingCategory = TryGetInt64(root, "remainingCategorySec");
            var alerts = TryGetStringArray(root, "alerts") ?? TryGetStringArray(root, "alertTypes") ?? [];

            return new DeviceSyncResult(
                Succeeded: true,
                RemainingGlobalSec: remainingGlobal,
                RemainingCategorySec: remainingCategory,
                Alerts: alerts,
                SignedPolicy: envelope,
                SignatureVerified: envelope is not null && signatureVerified);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or FormatException)
        {
            return new DeviceSyncResult(Succeeded: false, ErrorMessage: ex.Message);
        }
    }

    private bool VerifyEnvelope(SignedPolicyEnvelope envelope)
    {
        return _verifier.VerifyCanonicalJson(envelope.SnapshotJson, envelope.SignatureB64Url, envelope.KeyId);
    }

    private static SignedPolicyEnvelope? TryExtractPolicyEnvelope(JsonElement root)
    {
        // Format 1: { signedPolicy: { snapshot/policy, signature, keyId } }
        if (root.TryGetProperty("signedPolicy", out var signedPolicyEl) && signedPolicyEl.ValueKind == JsonValueKind.Object)
        {
            return ExtractFromObject(signedPolicyEl);
        }

        // Format 2: { snapshot/policy, signature, keyId } at root
        return ExtractFromObject(root);
    }

    private static SignedPolicyEnvelope? ExtractFromObject(JsonElement obj)
    {
        string? signature = TryGetString(obj, "signature") ?? TryGetString(obj, "signatureB64Url");
        if (string.IsNullOrWhiteSpace(signature))
        {
            return null;
        }

        JsonElement payloadElement;
        if (obj.TryGetProperty("snapshot", out var snapshotEl))
        {
            payloadElement = snapshotEl;
        }
        else if (obj.TryGetProperty("policy", out var policyEl))
        {
            payloadElement = policyEl;
        }
        else if (obj.TryGetProperty("payload", out var rawPayloadEl))
        {
            payloadElement = rawPayloadEl;
        }
        else
        {
            return null;
        }

        string snapshotJson = payloadElement.ValueKind == JsonValueKind.String
            ? payloadElement.GetString() ?? string.Empty
            : payloadElement.GetRawText();

        if (string.IsNullOrWhiteSpace(snapshotJson))
        {
            return null;
        }

        string? keyId = TryGetString(obj, "keyId");
        return new SignedPolicyEnvelope(snapshotJson, signature, keyId);
    }

    private static string? TryGetString(JsonElement obj, string propertyName)
    {
        if (obj.TryGetProperty(propertyName, out var el) && el.ValueKind == JsonValueKind.String)
        {
            return el.GetString();
        }

        return null;
    }

    private static string? TryGetNestedString(JsonElement obj, string parentName, string childName)
    {
        if (obj.TryGetProperty(parentName, out var parentEl) && parentEl.ValueKind == JsonValueKind.Object)
        {
            return TryGetString(parentEl, childName);
        }

        return null;
    }

    private static long? TryGetInt64(JsonElement obj, string propertyName)
    {
        if (obj.TryGetProperty(propertyName, out var el) && el.ValueKind == JsonValueKind.Number && el.TryGetInt64(out long value))
        {
            return value;
        }

        return null;
    }

    private static IReadOnlyList<string>? TryGetStringArray(JsonElement obj, string propertyName)
    {
        if (!obj.TryGetProperty(propertyName, out var el) || el.ValueKind != JsonValueKind.Array)
        {
            return null;
        }

        var list = new List<string>();
        foreach (var item in el.EnumerateArray())
        {
            if (item.ValueKind == JsonValueKind.String)
            {
                string? s = item.GetString();
                if (!string.IsNullOrWhiteSpace(s))
                {
                    list.Add(s);
                }
            }
        }

        return list;
    }
}
