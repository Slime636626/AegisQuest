using System.Security.Cryptography;
using System.Text;

namespace AegisQuest.Desktop.Services;

/// <summary>
/// Pure RFC 6238 5-minute offline TOTP authenticator (HMAC-SHA1, 300s period, 6 digits, ±1 window).
/// Cross-platform compatible with Android (<c>TotpAuthenticator.kt</c>) and Web (<c>totp.ts</c>).
/// </summary>
public static class TotpAuthenticator
{
    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    /// <summary>Default TOTP time step in seconds (5 minutes).</summary>
    public const int DefaultPeriodSeconds = 300;

    /// <summary>Default number of digits in generated codes.</summary>
    public const int DefaultDigits = 6;

    /// <summary>Generates a 160-bit CSPRNG secret encoded as unpadded Base32.</summary>
    public static string GenerateSecretBase32(int byteLength = 20)
    {
        var bytes = new byte[byteLength];
        RandomNumberGenerator.Fill(bytes);
        return Base32Encode(bytes);
    }

    /// <summary>Generates a 6-digit zero-padded RFC 6238 TOTP code for the given UTC time.</summary>
    public static string GenerateCode(
        string secretBase32,
        DateTimeOffset? utcNow = null,
        int periodSeconds = DefaultPeriodSeconds,
        int digits = DefaultDigits)
    {
        var key = Base32Decode(secretBase32);
        var unixSeconds = (utcNow ?? DateTimeOffset.UtcNow).ToUnixTimeSeconds();
        var counter = unixSeconds / periodSeconds;
        return ComputeHotp(key, counter, digits);
    }

    /// <summary>Verifies a 6-digit TOTP code 100% offline within ±<paramref name="window"/> steps.</summary>
    public static bool VerifyCode(
        string secretBase32,
        string? code,
        DateTimeOffset? utcNow = null,
        int periodSeconds = DefaultPeriodSeconds,
        int window = 1,
        int digits = DefaultDigits)
    {
        if (string.IsNullOrWhiteSpace(secretBase32) || string.IsNullOrWhiteSpace(code))
            return false;

        var normalized = new string([.. code.Where(char.IsDigit)]);
        if (normalized.Length != digits)
            return false;

        byte[] key;
        try
        {
            key = Base32Decode(secretBase32);
        }
        catch (FormatException)
        {
            return false;
        }

        if (key.Length == 0)
            return false;

        var unixSeconds = (utcNow ?? DateTimeOffset.UtcNow).ToUnixTimeSeconds();
        var currentCounter = unixSeconds / periodSeconds;
        var expectedBytes = Encoding.ASCII.GetBytes(normalized);

        for (var offset = -window; offset <= window; offset++)
        {
            var candidate = ComputeHotp(key, currentCounter + offset, digits);
            var candidateBytes = Encoding.ASCII.GetBytes(candidate);
            if (CryptographicOperations.FixedTimeEquals(candidateBytes, expectedBytes))
                return true;
        }

        return false;
    }

    /// <summary>Returns the number of seconds remaining in the current 5-minute window.</summary>
    public static long SecondsRemainingInWindow(
        DateTimeOffset? utcNow = null,
        int periodSeconds = DefaultPeriodSeconds)
    {
        var unixSeconds = (utcNow ?? DateTimeOffset.UtcNow).ToUnixTimeSeconds();
        var elapsed = unixSeconds % periodSeconds;
        return periodSeconds - elapsed;
    }

    /// <summary>Builds a standard <c>otpauth://totp/...</c> URI for authenticator apps.</summary>
    public static string BuildOtpAuthUri(
        string secretBase32,
        string accountLabel,
        int periodSeconds = DefaultPeriodSeconds,
        int digits = DefaultDigits)
    {
        var label = Uri.EscapeDataString($"AegisQuest:{accountLabel}");
        var issuer = Uri.EscapeDataString("AegisQuest");
        var secret = Uri.EscapeDataString(secretBase32.Trim().ToUpperInvariant());
        return $"otpauth://totp/{label}?secret={secret}&issuer={issuer}&algorithm=SHA1&digits={digits}&period={periodSeconds}";
    }

    private static string ComputeHotp(byte[] key, long counter, int digits)
    {
        Span<byte> counterBytes = stackalloc byte[8];
        for (var i = 7; i >= 0; i--)
        {
            counterBytes[i] = (byte)(counter & 0xFF);
            counter >>= 8;
        }

        using var hmac = new HMACSHA1(key);
        var hash = hmac.ComputeHash(counterBytes.ToArray());
        var offset = hash[^1] & 0x0F;
        var binaryCode =
            ((hash[offset] & 0x7F) << 24) |
            ((hash[offset + 1] & 0xFF) << 16) |
            ((hash[offset + 2] & 0xFF) << 8) |
            (hash[offset + 3] & 0xFF);

        var modulo = (int)Math.Pow(10, digits);
        var otp = binaryCode % modulo;
        return otp.ToString().PadLeft(digits, '0');
    }

    private static string Base32Encode(byte[] data)
    {
        if (data.Length == 0)
            return string.Empty;

        var result = new StringBuilder((data.Length * 8 + 4) / 5);
        int buffer = data[0];
        var next = 1;
        var bitsLeft = 8;

        while (bitsLeft > 0 || next < data.Length)
        {
            if (bitsLeft < 5)
            {
                if (next < data.Length)
                {
                    buffer = (buffer << 8) | data[next++];
                    bitsLeft += 8;
                }
                else
                {
                    var pad = 5 - bitsLeft;
                    buffer <<= pad;
                    bitsLeft += pad;
                }
            }

            var index = (buffer >> (bitsLeft - 5)) & 0x1F;
            bitsLeft -= 5;
            result.Append(Base32Alphabet[index]);
        }

        return result.ToString();
    }

    private static byte[] Base32Decode(string encoded)
    {
        var clean = new string([.. encoded.Trim().TrimEnd('=').ToUpperInvariant().Where(c => c != ' ' && c != '-')]);
        if (clean.Length == 0)
            return [];

        var output = new List<byte>(clean.Length * 5 / 8);
        var buffer = 0;
        var bitsLeft = 0;

        foreach (var ch in clean)
        {
            var value = Base32Alphabet.IndexOf(ch);
            if (value < 0)
                throw new FormatException($"Invalid Base32 character: {ch}");

            buffer = (buffer << 5) | value;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                output.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }

        return [.. output];
    }
}
