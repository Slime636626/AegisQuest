using System.Buffers.Binary;
using System.Text;

namespace AegisQuest.Windows.Core;

/// <summary>
/// Browser/DNS filtering mode matching <c>domain-sni-vectors.json</c>.
/// </summary>
public enum BrowserFilterMode
{
    BlocklistPlusServices,
    AllowlistOnly
}

/// <summary>
/// Service signature definition for blocking or categorizing an online service without HTTPS MITM.
/// </summary>
public sealed record ServiceSignature(
    string Id,
    string Name,
    string Category,
    IReadOnlyList<string> Domains,
    IReadOnlyList<string> WildcardSuffixes);

/// <summary>
/// Active DNS/SNI/QUIC/DoH filtering policy.
/// </summary>
public sealed record FilterPolicy(
    BrowserFilterMode BrowserMode,
    IReadOnlyList<string> BlockedServices,
    IReadOnlyList<string> BlockedDomains,
    IReadOnlyList<string> AllowlistDomains,
    bool BlockDoh = true,
    bool BlockQuic = true);

/// <summary>
/// Decision produced by <see cref="DnsSniFilterEngine"/> for a domain or SNI inspection.
/// </summary>
public sealed record FilterDecision(
    bool IsBlocked,
    string Reason,
    string? MatchedService = null);

/// <summary>
/// Cross-platform DNS query, TLS ClientHello SNI, QUIC UDP/443, DoH blocklist, service signature,
/// and <c>ALLOWLIST_ONLY</c> filtering engine (no HTTPS MITM required).
/// </summary>
public sealed class DnsSniFilterEngine
{
    /// <summary>
    /// Well-known DNS-over-HTTPS resolver hostnames blocked when <see cref="FilterPolicy.BlockDoh"/> is enabled.
    /// </summary>
    public static readonly IReadOnlyList<string> DefaultDohBlocklist =
    [
        "dns.google",
        "dns.google.com",
        "cloudflare-dns.com",
        "mozilla.cloudflare-dns.com",
        "one.one.one.one",
        "dns.quad9.net",
        "dns9.quad9.net",
        "doh.opendns.com",
        "dns.adguard.com",
        "dns.adguard-dns.com",
        "doh.dns.sb",
        "dns.nextdns.io",
        "doh.cleanbrowsing.org",
        "chrome.cloudflare-dns.com"
    ];

    /// <summary>
    /// Default built-in service signatures for common streaming, social, and gaming services.
    /// </summary>
    public static readonly IReadOnlyList<ServiceSignature> DefaultServiceSignatures =
    [
        new(
            Id: "youtube",
            Name: "YouTube",
            Category: "video",
            Domains: ["youtube.com", "youtu.be", "youtube-nocookie.com"],
            WildcardSuffixes: ["youtube.com", "googlevideo.com", "ytimg.com", "youtubei.googleapis.com"]),
        new(
            Id: "tiktok",
            Name: "TikTok",
            Category: "social",
            Domains: ["tiktok.com", "tiktokcdn.com"],
            WildcardSuffixes: ["tiktok.com", "tiktokcdn.com", "musical.ly"]),
        new(
            Id: "roblox",
            Name: "Roblox",
            Category: "gaming",
            Domains: ["roblox.com", "rbxcdn.com"],
            WildcardSuffixes: ["roblox.com", "rbxcdn.com"]),
        new(
            Id: "discord",
            Name: "Discord",
            Category: "messaging",
            Domains: ["discord.com", "discordapp.com", "discord.gg"],
            WildcardSuffixes: ["discord.com", "discordapp.com", "discordapp.net"]),
        new(
            Id: "twitch",
            Name: "Twitch",
            Category: "streaming",
            Domains: ["twitch.tv", "jtvnw.net"],
            WildcardSuffixes: ["twitch.tv", "jtvnw.net", "ttvnw.net"])
    ];

    private readonly Dictionary<string, ServiceSignature> _signatures;
    private readonly HashSet<string> _dohDomains;

    public DnsSniFilterEngine(
        IEnumerable<ServiceSignature>? serviceSignatures = null,
        IEnumerable<string>? dohDomains = null)
    {
        _signatures = new Dictionary<string, ServiceSignature>(StringComparer.OrdinalIgnoreCase);
        foreach (var sig in serviceSignatures ?? DefaultServiceSignatures)
        {
            _signatures[sig.Id] = sig;
        }

        _dohDomains = new HashSet<string>(
            (dohDomains ?? DefaultDohBlocklist).Select(NormalizeDomain),
            StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Evaluates whether a queried DNS hostname or TLS SNI hostname should be blocked under the given policy.
    /// </summary>
    public FilterDecision EvaluateDomain(string domain, FilterPolicy policy)
    {
        ArgumentNullException.ThrowIfNull(policy);
        if (string.IsNullOrWhiteSpace(domain))
        {
            return new FilterDecision(false, "EMPTY_DOMAIN");
        }

        string normalized = NormalizeDomain(domain);

        if (policy.BlockDoh && IsDomainInList(normalized, _dohDomains))
        {
            return new FilterDecision(true, "DOH_BLOCKED");
        }

        if (policy.BrowserMode == BrowserFilterMode.AllowlistOnly)
        {
            if (IsDomainInList(normalized, policy.AllowlistDomains))
            {
                return new FilterDecision(false, "ALLOWLISTED");
            }

            return new FilterDecision(true, "NOT_IN_ALLOWLIST");
        }

        // Blocklist + Services mode
        foreach (string serviceId in policy.BlockedServices)
        {
            if (_signatures.TryGetValue(serviceId, out var sig) && MatchesService(normalized, sig))
            {
                return new FilterDecision(true, "SERVICE_BLOCKED", sig.Id);
            }
        }

        if (IsDomainInList(normalized, policy.BlockedDomains))
        {
            return new FilterDecision(true, "DOMAIN_BLOCKED");
        }

        return new FilterDecision(false, "ALLOWED");
    }

    /// <summary>
    /// Determines whether outbound UDP traffic to the given destination port should be blocked to prevent QUIC bypass.
    /// </summary>
    public static bool ShouldBlockQuic(int destinationPort, FilterPolicy policy)
    {
        ArgumentNullException.ThrowIfNull(policy);
        return policy.BlockQuic && destinationPort == 443;
    }

    /// <summary>
    /// Extracts the first queried domain name from a raw RFC 1035 UDP DNS query packet.
    /// </summary>
    public static bool TryExtractDnsQueryDomain(ReadOnlySpan<byte> dnsPacket, out string domain)
    {
        domain = string.Empty;
        if (dnsPacket.Length < 12)
        {
            return false;
        }

        ushort questionCount = BinaryPrimitives.ReadUInt16BigEndian(dnsPacket.Slice(4, 2));
        if (questionCount == 0)
        {
            return false;
        }

        int offset = 12;
        var sb = new StringBuilder();
        int labels = 0;

        while (offset < dnsPacket.Length && labels++ < 128)
        {
            byte len = dnsPacket[offset++];
            if (len == 0)
            {
                if (sb.Length == 0)
                {
                    return false;
                }

                domain = sb.ToString().ToLowerInvariant();
                return true;
            }

            // Reject compression pointers in question section for safety
            if ((len & 0xC0) != 0 || offset + len > dnsPacket.Length)
            {
                return false;
            }

            if (sb.Length > 0)
            {
                sb.Append('.');
            }

            sb.Append(Encoding.ASCII.GetString(dnsPacket.Slice(offset, len)));
            offset += len;
        }

        return false;
    }

    /// <summary>
    /// Builds a minimal RFC 1035 NXDOMAIN response for a blocked DNS query packet.
    /// </summary>
    public static byte[] BuildNxDomainResponse(ReadOnlySpan<byte> queryPacket)
    {
        if (queryPacket.Length < 12)
        {
            return [];
        }

        byte[] response = queryPacket.ToArray();
        // QR = 1 (response), RCODE = 3 (NXDOMAIN), preserve RD
        response[2] = (byte)((response[2] & 0x01) | 0x80);
        response[3] = 0x83; // RA = 1, RCODE = 3
        response[6] = 0x00;
        response[7] = 0x00; // ANCOUNT = 0
        response[8] = 0x00;
        response[9] = 0x00; // NSCOUNT = 0
        response[10] = 0x00;
        response[11] = 0x00; // ARCOUNT = 0
        return response;
    }

    /// <summary>
    /// Parses a TLS ClientHello record to extract the Server Name Indication (SNI) hostname without decrypting traffic.
    /// </summary>
    public static bool TryExtractTlsSni(ReadOnlySpan<byte> tlsRecord, out string sni)
    {
        sni = string.Empty;

        // TLS record header (5 bytes): ContentType=0x16 (Handshake), Version (2), Length (2)
        if (tlsRecord.Length < 43 || tlsRecord[0] != 0x16)
        {
            return false;
        }

        int recordLength = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(3, 2));
        if (recordLength + 5 > tlsRecord.Length)
        {
            return false;
        }

        int pos = 5;
        // HandshakeType = 0x01 (ClientHello)
        if (tlsRecord[pos] != 0x01)
        {
            return false;
        }

        pos += 4; // Handshake type (1) + length (3)
        pos += 2; // Legacy version
        pos += 32; // Random

        if (pos >= tlsRecord.Length)
        {
            return false;
        }

        // Session ID
        int sessionIdLen = tlsRecord[pos++];
        pos += sessionIdLen;
        if (pos + 2 > tlsRecord.Length)
        {
            return false;
        }

        // Cipher suites
        int cipherSuitesLen = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(pos, 2));
        pos += 2 + cipherSuitesLen;
        if (pos + 1 > tlsRecord.Length)
        {
            return false;
        }

        // Compression methods
        int compMethodsLen = tlsRecord[pos++];
        pos += compMethodsLen;
        if (pos + 2 > tlsRecord.Length)
        {
            return false;
        }

        // Extensions
        int extensionsLen = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(pos, 2));
        pos += 2;
        int extensionsEnd = Math.Min(tlsRecord.Length, pos + extensionsLen);

        while (pos + 4 <= extensionsEnd)
        {
            ushort extType = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(pos, 2));
            ushort extLen = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(pos + 2, 2));
            pos += 4;

            if (pos + extLen > extensionsEnd)
            {
                return false;
            }

            if (extType == 0x0000 && extLen >= 5) // server_name extension
            {
                int listLen = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(pos, 2));
                int extPos = pos + 2;
                int listEnd = Math.Min(pos + extLen, extPos + listLen);

                while (extPos + 3 <= listEnd)
                {
                    byte nameType = tlsRecord[extPos++];
                    int nameLen = BinaryPrimitives.ReadUInt16BigEndian(tlsRecord.Slice(extPos, 2));
                    extPos += 2;

                    if (extPos + nameLen > listEnd)
                    {
                        return false;
                    }

                    if (nameType == 0x00) // host_name
                    {
                        sni = Encoding.ASCII.GetString(tlsRecord.Slice(extPos, nameLen)).ToLowerInvariant();
                        return !string.IsNullOrEmpty(sni);
                    }

                    extPos += nameLen;
                }
            }

            pos += extLen;
        }

        return false;
    }

    private static bool MatchesService(string normalizedDomain, ServiceSignature signature)
    {
        foreach (string exact in signature.Domains)
        {
            if (string.Equals(normalizedDomain, NormalizeDomain(exact), StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        foreach (string suffix in signature.WildcardSuffixes)
        {
            string normSuffix = NormalizeDomain(suffix);
            if (string.Equals(normalizedDomain, normSuffix, StringComparison.OrdinalIgnoreCase) ||
                normalizedDomain.EndsWith("." + normSuffix, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }

    private static bool IsDomainInList(string normalizedDomain, IEnumerable<string> candidates)
    {
        foreach (string candidate in candidates)
        {
            string normCandidate = NormalizeDomain(candidate);
            if (string.Equals(normalizedDomain, normCandidate, StringComparison.OrdinalIgnoreCase) ||
                normalizedDomain.EndsWith("." + normCandidate, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
        }

        return false;
    }

    private static string NormalizeDomain(string domain) => domain.Trim().TrimEnd('.').ToLowerInvariant();
}
