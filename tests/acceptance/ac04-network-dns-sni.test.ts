import { describe, it, expect } from 'vitest';
import dgram from 'node:dgram';
import {
  SERVICE_SIGNATURES,
  DOH_BLOCKLIST,
  matchDomainOrSni,
} from '@aegisquest/shared-core';
import { createDnsFilterServer } from '@aegisquest/network-dns';

function buildDnsQueryPacket(domain: string, id = 0x1234): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x0100, 2); // RD=1
  header.writeUInt16BE(1, 4); // QDCOUNT=1
  const labels = domain.split('.').map((part) => {
    const b = Buffer.from(part, 'ascii');
    return Buffer.concat([Buffer.from([b.length]), b]);
  });
  const qname = Buffer.concat([...labels, Buffer.from([0])]);
  const footer = Buffer.alloc(4);
  footer.writeUInt16BE(1, 0); // QTYPE=A
  footer.writeUInt16BE(1, 2); // QCLASS=IN
  return Buffer.concat([header, qname, footer]);
}

function queryUdpDns(port: number, domain: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    const timeout = setTimeout(() => {
      socket.close();
      reject(new Error(`DNS query timeout for ${domain}`));
    }, 3000);
    socket.once('message', (msg) => {
      clearTimeout(timeout);
      socket.close();
      resolve(msg);
    });
    socket.send(buildDnsQueryPacket(domain), port, '127.0.0.1', (err) => {
      if (err) {
        clearTimeout(timeout);
        socket.close();
        reject(err);
      }
    });
  });
}

describe('AC-04: Anti-Browser-Bypass DNS/SNI Filtering, DoH & QUIC Blocking', () => {
  it('blocks YouTube web & CDN domains when youtube service is blocked while allowing educational domains', () => {
    expect(SERVICE_SIGNATURES.length).toBeGreaterThanOrEqual(10);
    expect(DOH_BLOCKLIST).toContain('dns.google');

    const policy = {
      browserMode: 'BLOCKLIST_PLUS_SERVICES' as const,
      blockedServices: ['youtube'],
      blockedDomains: [],
      allowlistDomains: ['khanacademy.org'],
      blockDoh: true,
      blockQuic: true,
    };

    expect(matchDomainOrSni('youtube.com', policy).blocked).toBe(true);
    expect(matchDomainOrSni('m.youtube.com', policy).blocked).toBe(true);
    expect(matchDomainOrSni('youtu.be', policy).blocked).toBe(true);
    expect(matchDomainOrSni('rr1---sn-abcd.googlevideo.com', policy).blocked).toBe(true);
    expect(matchDomainOrSni('dns.google', policy).blocked).toBe(true);
    expect(matchDomainOrSni('cloudflare-dns.com', policy).blocked).toBe(true);
    expect(matchDomainOrSni('khanacademy.org', policy).blocked).toBe(false);
  });

  it('enforces ALLOWLIST_ONLY mode strictly', () => {
    const policy = {
      browserMode: 'ALLOWLIST_ONLY' as const,
      blockedServices: [],
      blockedDomains: [],
      allowlistDomains: ['khanacademy.org', 'duolingo.com'],
      blockDoh: true,
      blockQuic: true,
    };

    expect(matchDomainOrSni('khanacademy.org', policy).blocked).toBe(false);
    expect(matchDomainOrSni('random-games.example', policy).blocked).toBe(true);
  });

  it('serves live UDP DNS filter blocking m.youtube.com and dns.google (NXDOMAIN or 0.0.0.0)', async () => {
    const server = await createDnsFilterServer({
      host: '127.0.0.1',
      port: 0,
      policyProvider: () => ({
        browserMode: 'BLOCKLIST_PLUS_SERVICES',
        blockedServices: ['youtube'],
        blockedDomains: [],
        allowlistDomains: ['khanacademy.org'],
        blockDoh: true,
        blockQuic: true,
      }),
      upstreamResolver: async () => '93.184.216.34',
    });

    try {
      const ytResp = await queryUdpDns(server.port, 'm.youtube.com');
      const ytRcode = ytResp.readUInt16BE(2) & 0x000f;
      const ytZeroIp = ytResp.includes(Buffer.from([0, 0, 0, 0]));
      expect(ytRcode === 3 || ytZeroIp).toBe(true);

      const dohResp = await queryUdpDns(server.port, 'dns.google');
      const dohRcode = dohResp.readUInt16BE(2) & 0x000f;
      const dohZeroIp = dohResp.includes(Buffer.from([0, 0, 0, 0]));
      expect(dohRcode === 3 || dohZeroIp).toBe(true);

      const okResp = await queryUdpDns(server.port, 'khanacademy.org');
      const okRcode = okResp.readUInt16BE(2) & 0x000f;
      expect(okRcode).toBe(0);
    } finally {
      await server.close();
    }
  });
});
