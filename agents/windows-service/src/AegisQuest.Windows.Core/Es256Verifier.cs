using System.Buffers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace AegisQuest.Windows.Core;

/// <summary>
/// Recovery mode permitted for a break-glass unenroll challenge.
/// </summary>
public enum UnenrollRecoveryMode
{
    ServerSigned,
    OfflineRecoveryKey
}

/// <summary>
/// Break-glass unenroll challenge payload signed with ES256 over <c>deviceId||nonce||UNENROLL</c>.
/// </summary>
public sealed record UnenrollChallenge(
    string DeviceId,
    string Nonce,
    string Action,
    DateTimeOffset ExpiresAt,
    string SignatureB64Url,
    string? KeyId = null,
    UnenrollRecoveryMode RecoveryMode = UnenrollRecoveryMode.ServerSigned);

/// <summary>
/// Result of verifying a break-glass unenroll challenge.
/// </summary>
public sealed record ChallengeVerificationResult(bool IsValid, string? ErrorReason = null)
{
    /// <summary>
    /// Creates a successful verification result.
    /// </summary>
    public static ChallengeVerificationResult Success() => new(true);

    /// <summary>
    /// Creates a failed verification result with a diagnostic reason.
    /// </summary>
    public static ChallengeVerificationResult Fail(string reason) => new(false, reason);
}

/// <summary>
/// ES256 (NIST P-256) canonical JSON verifier and break-glass challenge-response validator.
/// </summary>
public sealed class Es256Verifier
{
    public const string RequiredUnenrollAction = "UNENROLL";
    public const int MinimumNonceLength = 16;

    private readonly Dictionary<string, ECDsa> _trustedKeys = new(StringComparer.Ordinal);
    private readonly HashSet<string> _usedNonces = new(StringComparer.Ordinal);
    private readonly object _nonceLock = new();

    /// <summary>
    /// Initializes a new instance of <see cref="Es256Verifier"/> with optional trusted SPKI PEM public keys.
    /// </summary>
    /// <param name="trustedPublicKeysPem">Optional mapping of key identifier to PEM-encoded NIST P-256 public key.</param>
    public Es256Verifier(IEnumerable<KeyValuePair<string, string>>? trustedPublicKeysPem = null)
    {
        if (trustedPublicKeysPem is null)
        {
            return;
        }

        foreach (var (keyId, pem) in trustedPublicKeysPem)
        {
            RegisterTrustedPublicKeyPem(keyId, pem);
        }
    }

    /// <summary>
    /// Registers a PEM-encoded NIST P-256 public key in the trusted key ring.
    /// </summary>
    /// <param name="keyId">Unique identifier for the key.</param>
    /// <param name="publicKeyPem">PEM-encoded SubjectPublicKeyInfo public key.</param>
    public void RegisterTrustedPublicKeyPem(string keyId, string publicKeyPem)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(keyId);
        ArgumentException.ThrowIfNullOrWhiteSpace(publicKeyPem);

        var ecdsa = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        ecdsa.ImportFromPem(publicKeyPem);
        _trustedKeys[keyId] = ecdsa;
    }

    /// <summary>
    /// Builds the canonical break-glass unenroll signing message: <c>deviceId||nonce||UNENROLL</c>.
    /// </summary>
    /// <param name="deviceId">Target device identifier.</param>
    /// <param name="nonce">Cryptographic nonce issued for the challenge.</param>
    /// <returns>Canonical UTF-8 string to be signed/verified with ES256.</returns>
    public static string BuildUnenrollMessage(string deviceId, string nonce)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(deviceId);
        ArgumentException.ThrowIfNullOrWhiteSpace(nonce);
        return $"{deviceId}||{nonce}||{RequiredUnenrollAction}";
    }

    /// <summary>
    /// Generates a cryptographically secure base64url challenge nonce.
    /// </summary>
    /// <param name="byteLength">Number of random bytes (minimum 16).</param>
    /// <returns>Base64url-encoded nonce string.</returns>
    public static string GenerateChallengeNonce(int byteLength = 24)
    {
        if (byteLength < 12)
        {
            throw new ArgumentOutOfRangeException(nameof(byteLength), "Nonce byte length must be at least 12.");
        }

        byte[] bytes = RandomNumberGenerator.GetBytes(byteLength);
        return Base64UrlEncode(bytes);
    }

    /// <summary>
    /// Canonicalizes JSON text by sorting object keys recursively in ordinal lexicographical order without whitespace.
    /// </summary>
    /// <param name="json">Raw JSON input.</param>
    /// <returns>Canonical JSON string matching cross-platform ES256 signing vectors.</returns>
    public static string CanonicalizeJson(string json)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(json);
        using var doc = JsonDocument.Parse(json);
        var buffer = new ArrayBufferWriter<byte>();
        using (var writer = new Utf8JsonWriter(buffer, new JsonWriterOptions { Indented = false }))
        {
            WriteCanonicalElement(writer, doc.RootElement);
        }

        return Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    /// <summary>
    /// Signs UTF-8 bytes with an ES256 (NIST P-256) private key using IEEE P1363 raw <c>r||s</c> format.
    /// </summary>
    /// <param name="privateKey">NIST P-256 private key.</param>
    /// <param name="messageBytes">Payload bytes to sign.</param>
    /// <returns>Base64url-encoded 64-byte IEEE P1363 signature.</returns>
    public static string SignData(ECDsa privateKey, ReadOnlySpan<byte> messageBytes)
    {
        ArgumentNullException.ThrowIfNull(privateKey);
        byte[] sig = privateKey.SignData(
            messageBytes,
            HashAlgorithmName.SHA256,
            DSASignatureFormat.IeeeP1363FixedFieldConcatenation);
        return Base64UrlEncode(sig);
    }

    /// <summary>
    /// Verifies a base64url-encoded ES256 signature against raw message bytes using a PEM public key.
    /// Supports IEEE P1363 raw <c>r||s</c> (64 bytes) and ASN.1 DER signatures.
    /// </summary>
    /// <param name="publicKeyPem">PEM-encoded NIST P-256 public key.</param>
    /// <param name="messageBytes">Signed message bytes.</param>
    /// <param name="signatureB64Url">Base64url-encoded signature.</param>
    /// <returns><c>true</c> if the signature is valid; otherwise <c>false</c>.</returns>
    public static bool VerifyWithPem(string publicKeyPem, ReadOnlySpan<byte> messageBytes, string signatureB64Url)
    {
        if (string.IsNullOrWhiteSpace(publicKeyPem) || string.IsNullOrWhiteSpace(signatureB64Url))
        {
            return false;
        }

        try
        {
            using var ecdsa = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            ecdsa.ImportFromPem(publicKeyPem);
            return VerifyWithKey(ecdsa, messageBytes, signatureB64Url);
        }
        catch (Exception ex) when (ex is CryptographicException or ArgumentException or FormatException)
        {
            return false;
        }
    }

    /// <summary>
    /// Verifies a canonical JSON payload signed with ES256 using the specified or registered key ring.
    /// </summary>
    /// <param name="payloadJson">Raw JSON payload.</param>
    /// <param name="signatureB64Url">Base64url-encoded signature.</param>
    /// <param name="keyId">Optional key identifier; if omitted, all trusted keys are checked.</param>
    /// <returns><c>true</c> if verified by a trusted key.</returns>
    public bool VerifyCanonicalJson(string payloadJson, string signatureB64Url, string? keyId = null)
    {
        if (string.IsNullOrWhiteSpace(payloadJson) || string.IsNullOrWhiteSpace(signatureB64Url))
        {
            return false;
        }

        string canonical = CanonicalizeJson(payloadJson);
        byte[] bytes = Encoding.UTF8.GetBytes(canonical);
        return VerifyWithKeyRing(bytes, signatureB64Url, keyId);
    }

    /// <summary>
    /// Verifies a break-glass unenroll challenge against the trusted key ring, checking action, nonce, expiry, replay, and ES256 signature.
    /// </summary>
    /// <param name="challenge">Submitted unenroll challenge payload.</param>
    /// <param name="expectedDeviceId">Device ID of this agent.</param>
    /// <param name="expectedNonce">Expected server- or agent-issued challenge nonce.</param>
    /// <param name="nowUtc">Current UTC timestamp for expiry verification.</param>
    /// <returns>Verification outcome with diagnostic error if rejected.</returns>
    public ChallengeVerificationResult VerifyUnenrollChallenge(
        UnenrollChallenge challenge,
        string expectedDeviceId,
        string expectedNonce,
        DateTimeOffset nowUtc)
    {
        ArgumentNullException.ThrowIfNull(challenge);
        ArgumentException.ThrowIfNullOrWhiteSpace(expectedDeviceId);
        ArgumentException.ThrowIfNullOrWhiteSpace(expectedNonce);

        if (!string.Equals(challenge.Action, RequiredUnenrollAction, StringComparison.Ordinal))
        {
            return ChallengeVerificationResult.Fail("Invalid action; expected UNENROLL.");
        }

        if (!string.Equals(challenge.DeviceId, expectedDeviceId, StringComparison.Ordinal))
        {
            return ChallengeVerificationResult.Fail("Challenge deviceId does not match this device.");
        }

        if (challenge.Nonce.Length < MinimumNonceLength)
        {
            return ChallengeVerificationResult.Fail("Challenge nonce is too short.");
        }

        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(challenge.Nonce),
                Encoding.UTF8.GetBytes(expectedNonce)))
        {
            return ChallengeVerificationResult.Fail("Challenge nonce mismatch.");
        }

        if (challenge.ExpiresAt <= nowUtc)
        {
            return ChallengeVerificationResult.Fail("Challenge has expired.");
        }

        lock (_nonceLock)
        {
            if (_usedNonces.Contains(challenge.Nonce))
            {
                return ChallengeVerificationResult.Fail("Challenge nonce has already been consumed.");
            }
        }

        string message = BuildUnenrollMessage(challenge.DeviceId, challenge.Nonce);
        byte[] messageBytes = Encoding.UTF8.GetBytes(message);

        if (!VerifyWithKeyRing(messageBytes, challenge.SignatureB64Url, challenge.KeyId))
        {
            return ChallengeVerificationResult.Fail("Invalid ES256 signature.");
        }

        lock (_nonceLock)
        {
            _usedNonces.Add(challenge.Nonce);
        }

        return ChallengeVerificationResult.Success();
    }

    /// <summary>
    /// Verifies raw message bytes against the trusted key ring.
    /// </summary>
    public bool VerifyWithKeyRing(ReadOnlySpan<byte> messageBytes, string signatureB64Url, string? keyId = null)
    {
        if (string.IsNullOrWhiteSpace(signatureB64Url) || _trustedKeys.Count == 0)
        {
            return false;
        }

        if (!string.IsNullOrWhiteSpace(keyId))
        {
            return _trustedKeys.TryGetValue(keyId, out var key) && VerifyWithKey(key, messageBytes, signatureB64Url);
        }

        foreach (var key in _trustedKeys.Values)
        {
            if (VerifyWithKey(key, messageBytes, signatureB64Url))
            {
                return true;
            }
        }

        return false;
    }

    private static bool VerifyWithKey(ECDsa key, ReadOnlySpan<byte> messageBytes, string signatureB64Url)
    {
        byte[] sig;
        try
        {
            sig = Base64UrlDecode(signatureB64Url);
        }
        catch (FormatException)
        {
            return false;
        }

        var format = sig.Length == 64
            ? DSASignatureFormat.IeeeP1363FixedFieldConcatenation
            : DSASignatureFormat.Rfc3279DerSequence;

        try
        {
            return key.VerifyData(messageBytes, sig, HashAlgorithmName.SHA256, format);
        }
        catch (CryptographicException)
        {
            return false;
        }
    }

    private static void WriteCanonicalElement(Utf8JsonWriter writer, JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                writer.WriteStartObject();
                var properties = element.EnumerateObject()
                    .OrderBy(p => p.Name, StringComparer.Ordinal);
                foreach (var prop in properties)
                {
                    writer.WritePropertyName(prop.Name);
                    WriteCanonicalElement(writer, prop.Value);
                }
                writer.WriteEndObject();
                break;

            case JsonValueKind.Array:
                writer.WriteStartArray();
                foreach (var item in element.EnumerateArray())
                {
                    WriteCanonicalElement(writer, item);
                }
                writer.WriteEndArray();
                break;

            default:
                element.WriteTo(writer);
                break;
        }
    }

    /// <summary>
    /// Encodes bytes as unpadded base64url (RFC 4648 Section 5).
    /// </summary>
    public static string Base64UrlEncode(ReadOnlySpan<byte> data)
    {
        return Convert.ToBase64String(data)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    /// <summary>
    /// Decodes an unpadded base64url string (RFC 4648 Section 5).
    /// </summary>
    public static byte[] Base64UrlDecode(string input)
    {
        string padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
            case 0: break;
            default: throw new FormatException("Invalid base64url length.");
        }

        return Convert.FromBase64String(padded);
    }
}
