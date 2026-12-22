import { describe, it, expect, vi } from 'vitest';
import dgram from 'node:dgram';
import {
  buildARecordResponse,
  buildNxdomainResponse,
  createDnsFilterServer,
  DeviceBindingRegistry,
  parseDnsQuery,
  PolicySyncClient,
  type WebSocketLike,
} from '../src/index.js';

function makeQuery(domain: string, id = 0xabcd): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(id, 0);
  header.writeUInt16BE(0x0100, 2);
  header.writeUInt16BE(1, 4);
  const labels = domain.split('.').map((p) => {
    const b = Buffer.from(p, 'ascii');
    return Buffer.concat([Buffer.from([b.length]), b]);
  });
  const footer = Buffer.alloc(4);
  footer.writeUInt16BE(1, 0); // A
  footer.writeUInt16BE(1, 2); // IN
  return Buffer.concat([header, ...labels, Buffer.from([0]), footer]);
}

function sendUdpQuery(port: number, domain: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket('udp4');
    const timer = setTimeout(() => {
      sock.close();
      reject(new Error(`Timeout querying ${domain}`));
    }, 3000);
    sock.once('message', (msg) => {
      clearTimeout(timer);
      sock.close();
      resolve(msg);
    });
    sock.send(makeQuery(domain), port, '127.0.0.1', (err) => {
      if (err) {
        clearTimeout(timer);
        sock.close();
        reject(err);
      }
    });
  });
}

describe('dns-packet', () => {
  it('parses valid queries and builds NXDOMAIN and A record responses', () => {
    const raw = makeQuery('M.YouTube.COM', 0x4242);
    const parsed = parseDnsQuery(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.id).toBe(0x4242);
    expect(parsed?.qname).toBe('m.youtube.com');

    const nx = buildNxdomainResponse(parsed!);
    expect(nx.readUInt16BE(0)).toBe(0x4242);
    expect(nx.readUInt16BE(2) & 0x000f).toBe(3);

    const a = buildARecordResponse(parsed!, '93.184.216.34', 120);
    expect(a.readUInt16BE(0)).toBe(0x4242);
    expect(a.readUInt16BE(2) & 0x000f).toBe(0);
    expect(a.readUInt16BE(6)).toBe(1);
    expect(a.subarray(a.length - 4)).toEqual(Buffer.from([93, 184, 216, 34]));
  });

  it('rejects malformed packets gracefully', () => {
    expect(parseDnsQuery(Buffer.alloc(4))).toBeNull();
    const badPtr = Buffer.alloc(20);
    badPtr.writeUInt16BE(1, 4);
    badPtr[12] = 0xc0;
    badPtr[13] = 0x0c; // self-referencing pointer loop
    expect(parseDnsQuery(badPtr)).toBeNull();
  });
});

describe('createDnsFilterServer', () => {
  it('blocks youtube/DoH with NXDOMAIN by default and allows educational domains', async () => {
    const server = await createDnsFilterServer({
      host: '127.0.0.1',
      port: 0,
      policyProvider: () => ({
        browserMode: 'BLOCKLIST_PLUS_SERVICES',
        blockedServices: ['youtube'],
        blockedDomains: ['bad.example'],
        allowlistDomains: ['khanacademy.org'],
        blockDoh: true,
        blockQuic: true,
      }),
      upstreamResolver: async () => '93.184.216.34',
    });

    try {
      const yt = await sendUdpQuery(server.port, 'm.youtube.com');
      expect(yt.readUInt16BE(2) & 0x000f).toBe(3);

      const doh = await sendUdpQuery(server.port, 'dns.google');
      expect(doh.readUInt16BE(2) & 0x000f).toBe(3);

      const ok = await sendUdpQuery(server.port, 'khanacademy.org');
      expect(ok.readUInt16BE(2) & 0x000f).toBe(0);
      expect(ok.subarray(ok.length - 4)).toEqual(Buffer.from([93, 184, 216, 34]));
    } finally {
      await server.close();
    }
  });

  it('supports sinkhole mode returning 0.0.0.0', async () => {
    const server = await createDnsFilterServer({
      host: '127.0.0.1',
      port: 0,
      blockMode: 'sinkhole',
      policyProvider: () => ({
        browserMode: 'BLOCKLIST_PLUS_SERVICES',
        blockedServices: ['tiktok'],
        blockedDomains: [],
        allowlistDomains: [],
        blockDoh: true,
        blockQuic: true,
      }),
      upstreamResolver: async () => '1.2.3.4',
    });

    try {
      const resp = await sendUdpQuery(server.port, 'tiktok.com');
      expect(resp.readUInt16BE(2) & 0x000f).toBe(0);
      expect(resp.subarray(resp.length - 4)).toEqual(Buffer.from([0, 0, 0, 0]));
    } finally {
      await server.close();
    }
  });
});

describe('DeviceBindingRegistry', () => {
  it('binds/looks up Smart TV and console by MAC/IP and tracks manual sessions', () => {
    let fakeNs = 1_000_000_000n;
    const registry = new DeviceBindingRegistry(() => fakeNs);

    registry.bindDevice({
      mac: 'AA-BB-CC-DD-EE-FF',
      ip: '192.168.1.50',
      deviceId: 'tv-living-room',
      label: 'Living Room TV',
      deviceType: 'smart-tv',
    });

    expect(registry.getByMac('aa:bb:cc:dd:ee:ff')?.deviceId).toBe('tv-living-room');
    expect(registry.getByIp('192.168.1.50')?.label).toBe('Living Room TV');

    const session = registry.startManualSession('aa:bb:cc:dd:ee:ff', 60);
    expect(session.remainingSeconds()).toBe(60);

    fakeNs += 25_000_000_000n;
    expect(session.remainingSeconds()).toBe(35);
    expect(registry.getActiveSession('aa:bb:cc:dd:ee:ff')).toBeDefined();

    fakeNs += 40_000_000_000n;
    expect(registry.getActiveSession('aa:bb:cc:dd:ee:ff')).toBeUndefined();

    expect(registry.unbindDevice('aa:bb:cc:dd:ee:ff')).toBe(true);
    expect(registry.getByIp('192.168.1.50')).toBeUndefined();
    registry.clearAll();
  });
});

describe('PolicySyncClient', () => {
  it('applies newer policy snapshots and ignores stale versions', () => {
    const handlers = new Map<string, (ev: { data?: unknown }) => void>();
    const fakeWs: WebSocketLike = {
      addEventListener(event, listener) {
        handlers.set(event, listener);
      },
      close: vi.fn(),
    };

    const received: number[] = [];
    const client = new PolicySyncClient({
      url: 'ws://127.0.0.1:9999/sync',
      onPolicy: (_policy, version) => received.push(version),
      createSocket: () => fakeWs,
    });

    client.connect();
    const onMessage = handlers.get('message')!;
    const policy = {
      browserMode: 'BLOCKLIST_PLUS_SERVICES' as const,
      blockedServices: ['youtube'],
      blockedDomains: [],
      allowlistDomains: [],
      blockDoh: true,
      blockQuic: true,
    };

    onMessage({ data: JSON.stringify({ type: 'POLICY_SNAPSHOT', version: 2, policy }) });
    onMessage({ data: JSON.stringify({ type: 'POLICY_SNAPSHOT', version: 1, policy }) });
    onMessage({ data: JSON.stringify({ type: 'POLICY_SNAPSHOT', version: 3, policy }) });

    expect(received).toEqual([2, 3]);
    client.close();
    expect(fakeWs.close).toHaveBeenCalledTimes(1);
  });
});
