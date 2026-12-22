import { describe, it, expect } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import {
  createTcpDnsFilterServer,
  HttpPolicySyncClient,
  SsePolicySyncClient,
} from '../src/index.js';

function makeQuery(domain: string, id = 0x1122): Buffer {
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

function frameTcp(payload: Buffer): Buffer {
  const len = Buffer.alloc(2);
  len.writeUInt16BE(payload.length, 0);
  return Buffer.concat([len, payload]);
}

function sendTcpQueries(
  port: number,
  queries: Buffer[],
  fragmentBytes = false,
): Promise<Buffer[]> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: '127.0.0.1', port });
    const responses: Buffer[] = [];
    let buffer = Buffer.alloc(0);

    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error('TCP DNS timeout'));
    }, 3000);

    sock.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    sock.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const msgLen = buffer.readUInt16BE(0);
        if (buffer.length < 2 + msgLen) break;
        responses.push(buffer.subarray(2, 2 + msgLen));
        buffer = buffer.subarray(2 + msgLen);
      }
      if (responses.length === queries.length) {
        clearTimeout(timer);
        sock.end();
        resolve(responses);
      }
    });

    sock.on('connect', () => {
      const combined = Buffer.concat(queries.map(frameTcp));
      if (fragmentBytes) {
        sock.write(combined.subarray(0, 1));
        setTimeout(() => sock.write(combined.subarray(1, 10)), 10);
        setTimeout(() => sock.write(combined.subarray(10)), 20);
      } else {
        sock.write(combined);
      }
    });
  });
}

describe('createTcpDnsFilterServer', () => {
  it('blocks youtube/DoH with NXDOMAIN and allows educational domains over TCP', async () => {
    const server = await createTcpDnsFilterServer({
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
      const [yt, doh, ok] = await sendTcpQueries(server.port, [
        makeQuery('m.youtube.com', 0x0001),
        makeQuery('dns.google', 0x0002),
        makeQuery('khanacademy.org', 0x0003),
      ]);

      expect(yt!.readUInt16BE(0)).toBe(0x0001);
      expect(yt!.readUInt16BE(2) & 0x000f).toBe(3);

      expect(doh!.readUInt16BE(0)).toBe(0x0002);
      expect(doh!.readUInt16BE(2) & 0x000f).toBe(3);

      expect(ok!.readUInt16BE(0)).toBe(0x0003);
      expect(ok!.readUInt16BE(2) & 0x000f).toBe(0);
      expect(ok!.subarray(ok!.length - 4)).toEqual(Buffer.from([93, 184, 216, 34]));
    } finally {
      await server.close();
    }
  });

  it('handles fragmented TCP frames and sinkhole mode', async () => {
    const server = await createTcpDnsFilterServer({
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
      const [resp] = await sendTcpQueries(server.port, [makeQuery('tiktok.com', 0x2233)], true);
      expect(resp!.readUInt16BE(0)).toBe(0x2233);
      expect(resp!.readUInt16BE(2) & 0x000f).toBe(0);
      expect(resp!.subarray(resp!.length - 4)).toEqual(Buffer.from([0, 0, 0, 0]));
    } finally {
      await server.close();
    }
  });
});

describe('HttpPolicySyncClient', () => {
  it('polls HTTP policy endpoint and applies only newer versions', async () => {
    let version = 2;
    const server = http.createServer((req, res) => {
      expect(req.headers.authorization).toBe('Bearer secret-tok');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          type: 'POLICY_SNAPSHOT',
          version,
          policy: {
            browserMode: 'BLOCKLIST_PLUS_SERVICES',
            blockedServices: ['youtube'],
            blockedDomains: [],
            allowlistDomains: [],
            blockDoh: true,
            blockQuic: true,
          },
        }),
      );
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    const versions: number[] = [];
    const client = new HttpPolicySyncClient({
      url: `http://127.0.0.1:${port}/policy`,
      token: 'secret-tok',
      onPolicy: (_p, v) => versions.push(v),
    });

    try {
      expect(await client.pollOnce()).toBe(true);
      expect(await client.pollOnce()).toBe(false); // same version ignored
      version = 5;
      expect(await client.pollOnce()).toBe(true);
      expect(versions).toEqual([2, 5]);
    } finally {
      client.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('SsePolicySyncClient', () => {
  it('receives monotonic policy snapshots over text/event-stream', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive',
      });
      const basePolicy = {
        browserMode: 'BLOCKLIST_PLUS_SERVICES',
        blockedServices: ['youtube'],
        blockedDomains: [],
        allowlistDomains: [],
        blockDoh: true,
        blockQuic: true,
      };
      res.write(`data: ${JSON.stringify({ type: 'POLICY_SNAPSHOT', version: 3, policy: basePolicy })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: 'POLICY_SNAPSHOT', version: 2, policy: basePolicy })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: 'POLICY_SNAPSHOT', version: 4, policy: basePolicy })}\n\n`);
      res.end();
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    const versions: number[] = [];
    const client = new SsePolicySyncClient({
      url: `http://127.0.0.1:${port}/stream`,
      reconnectDelayMs: 60_000,
      onPolicy: (_p, v) => versions.push(v),
    });

    try {
      client.connect();
      for (let i = 0; i < 40 && versions.length < 2; i++) {
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(versions).toEqual([3, 4]);
    } finally {
      client.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
