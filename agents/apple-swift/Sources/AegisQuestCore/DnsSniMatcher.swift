import Foundation

public struct ServiceSignature: Codable, Sendable {
    public let id: String
    public let name: String
    public let category: String
    public let domains: [String]
    public let wildcardSuffixes: [String]
}

public enum BrowserFilterMode: String, Codable, Sendable {
    case blocklistPlusServices = "BLOCKLIST_PLUS_SERVICES"
    case allowlistOnly = "ALLOWLIST_ONLY"
}

public struct NetworkFilterPolicy: Codable, Sendable {
    public let browserMode: BrowserFilterMode
    public let blockedServices: [String]
    public let blockedDomains: [String]
    public let allowlistDomains: [String]
    public let blockDoh: Bool
    public let blockQuic: Bool

    public init(
        browserMode: BrowserFilterMode = .blocklistPlusServices,
        blockedServices: [String] = [],
        blockedDomains: [String] = [],
        allowlistDomains: [String] = [],
        blockDoh: Bool = true,
        blockQuic: Bool = true
    ) {
        self.browserMode = browserMode
        self.blockedServices = blockedServices
        self.blockedDomains = blockedDomains
        self.allowlistDomains = allowlistDomains
        self.blockDoh = blockDoh
        self.blockQuic = blockQuic
    }
}

public enum DomainBlockReason: String, Codable, Sendable {
    case serviceBlocked = "SERVICE_BLOCKED"
    case domainBlocked = "DOMAIN_BLOCKED"
    case dohBlocked = "DOH_BLOCKED"
    case notInAllowlist = "NOT_IN_ALLOWLIST"
}

public struct DomainMatchResult: Sendable {
    public let blocked: Bool
    public let reason: DomainBlockReason?
    public let matchedService: String?

    public init(blocked: Bool, reason: DomainBlockReason? = nil, matchedService: String? = nil) {
        self.blocked = blocked
        self.reason = reason
        self.matchedService = matchedService
    }
}

/// DNS and plaintext TLS SNI matcher synchronized with `@aegisquest/shared-core` service signatures
/// and DoH blocklist. Operates without any custom Root CA or HTTPS MITM.
public enum DnsSniMatcher {
    public static let serviceSignatures: [ServiceSignature] = [
        ServiceSignature(id: "youtube", name: "YouTube", category: "video",
                         domains: ["youtube.com", "youtu.be", "youtube-nocookie.com", "ytimg.com"],
                         wildcardSuffixes: ["googlevideo.com", "youtubei.googleapis.com"]),
        ServiceSignature(id: "tiktok", name: "TikTok", category: "social",
                         domains: ["tiktok.com", "tiktokcdn.com", "tiktokv.com", "musical.ly"],
                         wildcardSuffixes: ["tiktokcdn-us.com", "byteoversea.com"]),
        ServiceSignature(id: "instagram", name: "Instagram", category: "social",
                         domains: ["instagram.com", "cdninstagram.com", "ig.me"],
                         wildcardSuffixes: ["fbcdn.net"]),
        ServiceSignature(id: "roblox", name: "Roblox", category: "gaming",
                         domains: ["roblox.com", "rbxcdn.com", "rbx.com"],
                         wildcardSuffixes: ["roblox.qq.com"]),
        ServiceSignature(id: "minecraft", name: "Minecraft", category: "gaming",
                         domains: ["minecraft.net", "mojang.com", "minecraftservices.com"],
                         wildcardSuffixes: ["minecraft-services.net"]),
        ServiceSignature(id: "discord", name: "Discord", category: "messaging",
                         domains: ["discord.com", "discordapp.com", "discordapp.net", "discord.gg"],
                         wildcardSuffixes: ["discord.media"]),
        ServiceSignature(id: "twitch", name: "Twitch", category: "streaming",
                         domains: ["twitch.tv", "ttvnw.net", "jtvnw.net"],
                         wildcardSuffixes: ["ext-twitch.tv"]),
        ServiceSignature(id: "netflix", name: "Netflix", category: "streaming",
                         domains: ["netflix.com", "nflxvideo.net", "nflximg.net", "nflxso.net"],
                         wildcardSuffixes: ["nflxext.com"]),
        ServiceSignature(id: "snapchat", name: "Snapchat", category: "social",
                         domains: ["snapchat.com", "sc-cdn.net", "snap.com"],
                         wildcardSuffixes: ["snap-dev.net"]),
        ServiceSignature(id: "reddit", name: "Reddit", category: "social",
                         domains: ["reddit.com", "redd.it", "redditmedia.com", "redditstatic.com"],
                         wildcardSuffixes: []),
        ServiceSignature(id: "poki-games", name: "Poki Games", category: "gaming",
                         domains: ["poki.com", "poki-gdn.com"],
                         wildcardSuffixes: ["poki.io"]),
        ServiceSignature(id: "epic-games", name: "Epic Games", category: "gaming",
                         domains: ["epicgames.com", "unrealengine.com", "fortnite.com"],
                         wildcardSuffixes: ["epicgames.dev"]),
        ServiceSignature(id: "steam", name: "Steam", category: "gaming",
                         domains: ["steampowered.com", "steamcommunity.com", "steamstatic.com"],
                         wildcardSuffixes: ["steamcontent.com"]),
        ServiceSignature(id: "facebook", name: "Facebook", category: "social",
                         domains: ["facebook.com", "fb.com", "messenger.com"],
                         wildcardSuffixes: ["fbsbx.com"]),
        ServiceSignature(id: "x-twitter", name: "X (Twitter)", category: "social",
                         domains: ["x.com", "twitter.com", "t.co", "twimg.com"],
                         wildcardSuffixes: []),
    ]

    public static let dohBlocklist: [String] = [
        "dns.google",
        "dns.google.com",
        "cloudflare-dns.com",
        "1dot1dot1dot1.cloudflare-dns.com",
        "mozilla.cloudflare-dns.com",
        "dns.quad9.net",
        "dns.adguard.com",
        "dns.adguard-dns.com",
        "doh.opendns.com",
        "dns.nextdns.io",
        "doh.cleanbrowsing.org",
        "dns.controld.com",
        "sky.rethinkdns.com",
    ]

    public static func match(domainOrSni: String, policy: NetworkFilterPolicy) -> DomainMatchResult {
        let host = normalizeDomain(domainOrSni)
        guard !host.isEmpty else { return DomainMatchResult(blocked: false) }

        if policy.blockDoh && dohBlocklist.contains(where: { matchesDomainOrSubdomain(host, pattern: $0) }) {
            return DomainMatchResult(blocked: true, reason: .dohBlocked)
        }

        if policy.allowlistDomains.contains(where: { matchesDomainOrSubdomain(host, pattern: $0) }) {
            return DomainMatchResult(blocked: false)
        }

        if policy.browserMode == .allowlistOnly {
            return DomainMatchResult(blocked: true, reason: .notInAllowlist)
        }

        let blockedServices = Set(policy.blockedServices.map { $0.lowercased() })
        for sig in serviceSignatures where blockedServices.contains(sig.id.lowercased()) {
            let matched = sig.domains.contains(where: { matchesDomainOrSubdomain(host, pattern: $0) })
                || sig.wildcardSuffixes.contains(where: { matchesDomainOrSubdomain(host, pattern: $0) })
            if matched {
                return DomainMatchResult(blocked: true, reason: .serviceBlocked, matchedService: sig.id)
            }
        }

        if policy.blockedDomains.contains(where: { matchesDomainOrSubdomain(host, pattern: $0) }) {
            return DomainMatchResult(blocked: true, reason: .domainBlocked)
        }

        return DomainMatchResult(blocked: false)
    }

    private static func normalizeDomain(_ input: String) -> String {
        var s = input.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        while s.hasSuffix(".") {
            s.removeLast()
        }
        return s
    }

    private static func matchesDomainOrSubdomain(_ host: String, pattern: String) -> Bool {
        var norm = normalizeDomain(pattern)
        if norm.hasPrefix("*.") {
            norm = String(norm.dropFirst(2))
        }
        guard !norm.isEmpty else { return false }
        return host == norm || host.hasSuffix(".\(norm)")
    }
}
