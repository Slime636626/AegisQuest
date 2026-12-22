export const DEFAULT_DOH_IPV4_ENDPOINTS: readonly string[] = [
  '1.1.1.1',
  '1.0.0.1',
  '8.8.8.8',
  '8.8.4.4',
  '9.9.9.9',
  '149.112.112.112',
  '208.67.222.222',
  '208.67.220.220',
];

export interface NftablesConfig {
  childUids: number[];
  adminUids?: number[];
  dnsFilterPort: number;
  blockDoh?: boolean;
  blockQuic?: boolean;
  dohIps?: readonly string[];
}

export function generateNftablesRuleset(config: NftablesConfig): string {
  const {
    childUids,
    adminUids = [],
    dnsFilterPort,
    blockDoh = true,
    blockQuic = true,
    dohIps = DEFAULT_DOH_IPV4_ENDPOINTS,
  } = config;

  if (!Number.isInteger(dnsFilterPort) || dnsFilterPort <= 0 || dnsFilterPort > 65535) {
    throw new Error(`Invalid dnsFilterPort: ${dnsFilterPort}`);
  }

  const lines: string[] = [
    'table inet aegisquest {',
    '  set doh_ipv4 {',
    '    type ipv4_addr',
    `    elements = { ${dohIps.join(', ')} }`,
    '  }',
    '',
    '  chain nat_output {',
    '    type nat hook output priority -100; policy accept;',
  ];

  // Admin / parent UIDs are explicitly unrestricted
  for (const uid of adminUids) {
    lines.push(`    meta skuid ${uid} return comment "admin-unrestricted"`);
  }

  for (const uid of childUids) {
    lines.push(
      `    meta skuid ${uid} udp dport 53 ip daddr != 127.0.0.1 dnat to 127.0.0.1:${dnsFilterPort} comment "redirect-dns-udp-${uid}"`,
    );
    lines.push(
      `    meta skuid ${uid} tcp dport 53 ip daddr != 127.0.0.1 dnat to 127.0.0.1:${dnsFilterPort} comment "redirect-dns-tcp-${uid}"`,
    );
  }

  lines.push('  }', '', '  chain filter_output {', '    type filter hook output priority 0; policy accept;');

  // Admin / parent UIDs are explicitly unrestricted
  for (const uid of adminUids) {
    lines.push(`    meta skuid ${uid} return comment "admin-unrestricted"`);
  }

  for (const uid of childUids) {
    // Always block DNS-over-TLS (TCP/853) and DNS-over-QUIC (UDP/853)
    lines.push(`    meta skuid ${uid} tcp dport 853 reject comment "block-dot-${uid}"`);
    lines.push(`    meta skuid ${uid} udp dport 853 reject comment "block-doq-${uid}"`);

    if (blockQuic) {
      lines.push(`    meta skuid ${uid} udp dport 443 reject comment "block-quic-${uid}"`);
    }

    if (blockDoh) {
      lines.push(`    meta skuid ${uid} ip daddr @doh_ipv4 tcp dport 443 reject comment "block-doh-${uid}"`);
    }
  }

  lines.push('  }', '}');
  return lines.join('\n') + '\n';
}
