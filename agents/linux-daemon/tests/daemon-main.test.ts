import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { BackendSyncClient, startDaemon } from '../src/index.js';

function httpGet(port: number, urlPath: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method: 'GET', headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

async function startMockBackend(): Promise<{
  url: string;
  receivedSyncBodies: Array<Record<string, unknown>>;
  lastAuth: string | undefined;
  close(): Promise<void>;
}> {
  const receivedSyncBodies: Array<Record<string, unknown>> = [];
  let lastAuth: string | undefined;

  const server = http.createServer((req, res) => {
    lastAuth = req.headers.authorization;
    if (req.method === 'GET' && req.url === '/api/devices/dev-1/policy') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          version: 7,
          policy: {
            browserMode: 'BLOCKLIST_PLUS_SERVICES',
            blockedServices: ['youtube'],
            blockedDomains: [],
            allowlistDomains: ['khanacademy.org'],
            blockDoh: true,
            blockQuic: true,
          },
        }),
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/api/devices/dev-1/sync') {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        receivedSyncBodies.push(JSON.parse(raw) as Record<string, unknown>);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ version: 8, policy: { blockedServices: ['youtube', 'tiktok'] } }));
      });
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    receivedSyncBodies,
    get lastAuth() {
      return lastAuth;
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

describe('BackendSyncClient', () => {
  it('fetches device policy and posts usage sync deltas with bearer auth', async () => {
    const mock = await startMockBackend();
    try {
      const client = new BackendSyncClient({
        baseUrl: mock.url,
        deviceId: 'dev-1',
        deviceToken: 'tok-abc',
      });

      const policy = await client.fetchPolicy();
      expect(policy.version).toBe(7);
      expect(mock.lastAuth).toBe('Bearer tok-abc');

      const syncResp = await client.syncUsage({
        deviceId: 'dev-1',
        usageDeltas: [{ uid: 2002, childProfileId: 'child-1', consumedSeconds: 120 }],
      });
      expect(syncResp?.version).toBe(8);
      expect(mock.receivedSyncBodies).toHaveLength(1);
      expect(mock.receivedSyncBodies[0]?.deviceId).toBe('dev-1');
    } finally {
      await mock.close();
    }
  });
});

describe('startDaemon (live dry-run entrypoint)', () => {
  it('starts in dry-run mode, wires IPC/ledger/nftables/sync, and shuts down cleanly', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aq-daemon-'));
    const ledgerPath = path.join(tmp, 'ledger.json');
    const mock = await startMockBackend();
    const logs: string[] = [];

    const daemon = await startDaemon({
      dryRun: true,
      ledgerPath,
      ledgerSecret: 'unit-test-secret',
      adminUids: [1000],
      children: [{ uid: 2002, childProfileId: 'child-1', username: 'alex' }],
      dnsFilterPort: 5353,
      backendUrl: mock.url,
      deviceId: 'dev-1',
      deviceToken: 'tok-abc',
      syncIntervalMs: 60_000,
      logger: (msg) => logs.push(msg),
    });

    try {
      expect(daemon.dryRun).toBe(true);
      expect(daemon.lastNftablesRuleset).toContain('meta skuid 1000 return');
      expect(daemon.lastNftablesRuleset).toContain('meta skuid 2002 udp dport 53');

      // Wait briefly for initial policy poll
      for (let i = 0; i < 20 && daemon.lastPolicyVersion === null; i++) {
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(daemon.lastPolicyVersion).toBe(7);

      const childToken = daemon.tokenStore.issueToken(2002);
      const status = await httpGet(daemon.ipcPort, '/status', { authorization: `Bearer ${childToken}` });
      expect(status.status).toBe(200);
      const body = JSON.parse(status.body) as Record<string, unknown>;
      expect(body.uid).toBe(2002);
      expect(body.enforced).toBe(true);
      expect(body.dryRun).toBe(true);
      expect(body.policyVersion).toBe(7);

      daemon.ledger.recordConsumed(2002, 42);
    } finally {
      await daemon.stop();
      await mock.close();
    }

    expect(fs.existsSync(ledgerPath)).toBe(true);
    expect(logs.some((m) => m.includes('DRY-RUN'))).toBe(true);
    expect(logs.some((m) => m.includes('Shutdown complete'))).toBe(true);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});
