export type ServiceCategory =
  | 'video'
  | 'social'
  | 'gaming'
  | 'messaging'
  | 'streaming'
  | 'education'
  | 'other';

export interface ServiceSignature {
  id: string;
  name: string;
  category: ServiceCategory;
  domains: string[];
  wildcardSuffixes: string[];
}

export interface NetworkFilterPolicy {
  browserMode: 'BLOCKLIST_PLUS_SERVICES' | 'ALLOWLIST_ONLY';
  blockedServices: string[];
  blockedDomains: string[];
  allowlistDomains: string[];
  blockDoh: boolean;
  blockQuic: boolean;
}

export interface DomainMatchResult {
  blocked: boolean;
  reason?: 'SERVICE_BLOCKED' | 'DOMAIN_BLOCKED' | 'DOH_BLOCKED' | 'NOT_IN_ALLOWLIST';
  matchedService?: string;
}

export const SERVICE_SIGNATURES: ServiceSignature[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'video',
    domains: ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'ytimg.com'],
    wildcardSuffixes: ['googlevideo.com', 'youtubei.googleapis.com'],
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    category: 'social',
    domains: ['tiktok.com', 'tiktokcdn.com', 'tiktokv.com', 'musical.ly'],
    wildcardSuffixes: ['tiktokcdn-us.com', 'byteoversea.com'],
  },
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'social',
    domains: ['instagram.com', 'cdninstagram.com', 'ig.me'],
    wildcardSuffixes: ['fbcdn.net'],
  },
  {
    id: 'roblox',
    name: 'Roblox',
    category: 'gaming',
    domains: ['roblox.com', 'rbxcdn.com', 'rbx.com'],
    wildcardSuffixes: ['roblox.qq.com'],
  },
  {
    id: 'minecraft',
    name: 'Minecraft',
    category: 'gaming',
    domains: ['minecraft.net', 'mojang.com', 'minecraftservices.com'],
    wildcardSuffixes: ['minecraft-services.net'],
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'messaging',
    domains: ['discord.com', 'discordapp.com', 'discordapp.net', 'discord.gg'],
    wildcardSuffixes: ['discord.media'],
  },
  {
    id: 'twitch',
    name: 'Twitch',
    category: 'streaming',
    domains: ['twitch.tv', 'ttvnw.net', 'jtvnw.net'],
    wildcardSuffixes: ['ext-twitch.tv'],
  },
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'streaming',
    domains: ['netflix.com', 'nflxvideo.net', 'nflximg.net', 'nflxso.net'],
    wildcardSuffixes: ['nflxext.com'],
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    category: 'social',
    domains: ['snapchat.com', 'sc-cdn.net', 'snap.com'],
    wildcardSuffixes: ['snap-dev.net'],
  },
  {
    id: 'reddit',
    name: 'Reddit',
    category: 'social',
    domains: ['reddit.com', 'redd.it', 'redditmedia.com', 'redditstatic.com'],
    wildcardSuffixes: [],
  },
  {
    id: 'poki-games',
    name: 'Poki Games',
    category: 'gaming',
    domains: ['poki.com', 'poki-gdn.com'],
    wildcardSuffixes: ['poki.io'],
  },
  {
    id: 'epic-games',
    name: 'Epic Games',
    category: 'gaming',
    domains: ['epicgames.com', 'unrealengine.com', 'fortnite.com'],
    wildcardSuffixes: ['epicgames.dev'],
  },
  {
    id: 'steam',
    name: 'Steam',
    category: 'gaming',
    domains: ['steampowered.com', 'steamcommunity.com', 'steamstatic.com'],
    wildcardSuffixes: ['steamcontent.com'],
  },
  {
    id: 'facebook',
    name: 'Facebook',
    category: 'social',
    domains: ['facebook.com', 'fb.com', 'messenger.com'],
    wildcardSuffixes: ['fbsbx.com'],
  },
  {
    id: 'x-twitter',
    name: 'X (Twitter)',
    category: 'social',
    domains: ['x.com', 'twitter.com', 't.co', 'twimg.com'],
    wildcardSuffixes: [],
  },
];

export const DOH_BLOCKLIST: string[] = [
  'dns.google',
  'dns.google.com',
  'cloudflare-dns.com',
  '1dot1dot1dot1.cloudflare-dns.com',
  'mozilla.cloudflare-dns.com',
  'dns.quad9.net',
  'dns.adguard.com',
  'dns.adguard-dns.com',
  'doh.opendns.com',
  'dns.nextdns.io',
  'doh.cleanbrowsing.org',
  'dns.controld.com',
  'sky.rethinkdns.com',
];

function normalizeDomain(input: string): string {
  return input.trim().toLowerCase().replace(/\.+$/, '');
}

function matchesDomainOrSubdomain(host: string, pattern: string): boolean {
  const normPattern = normalizeDomain(pattern).replace(/^\*\./, '');
  if (!normPattern) return false;
  return host === normPattern || host.endsWith(`.${normPattern}`);
}

export function matchDomainOrSni(
  domainOrSni: string,
  policy: NetworkFilterPolicy,
): DomainMatchResult {
  const host = normalizeDomain(domainOrSni);
  if (!host) {
    return { blocked: false };
  }

  // Always block known DoH endpoints when blockDoh is enabled
  if (policy.blockDoh && DOH_BLOCKLIST.some((d) => matchesDomainOrSubdomain(host, d))) {
    return { blocked: true, reason: 'DOH_BLOCKED' };
  }

  // Explicit allowlist check
  const isAllowlisted = policy.allowlistDomains.some((d) => matchesDomainOrSubdomain(host, d));
  if (isAllowlisted) {
    return { blocked: false };
  }

  if (policy.browserMode === 'ALLOWLIST_ONLY') {
    return { blocked: true, reason: 'NOT_IN_ALLOWLIST' };
  }

  // Service signature check
  const blockedSet = new Set(policy.blockedServices.map((s) => s.toLowerCase()));
  for (const sig of SERVICE_SIGNATURES) {
    if (!blockedSet.has(sig.id.toLowerCase())) continue;
    const matched =
      sig.domains.some((d) => matchesDomainOrSubdomain(host, d)) ||
      sig.wildcardSuffixes.some((s) => matchesDomainOrSubdomain(host, s));
    if (matched) {
      return { blocked: true, reason: 'SERVICE_BLOCKED', matchedService: sig.id };
    }
  }

  // Custom domain blocklist
  if (policy.blockedDomains.some((d) => matchesDomainOrSubdomain(host, d))) {
    return { blocked: true, reason: 'DOMAIN_BLOCKED' };
  }

  return { blocked: false };
}
