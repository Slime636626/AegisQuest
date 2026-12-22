import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {
  createIpcBridge,
  DEFAULT_DOH_IPV4_ENDPOINTS,
  generateNftablesRuleset,
  OfflineLedger,
  scanChildProcesses,
  UidPolicyRouter,
  UidTokenStore,
} from '../src/index.js';

function httpGet(port: number, urlPath: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method: 'GET', headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        resolve({ status: res.statusCode ?? 0, body });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('UidPolicyRouter', () => {
  it('separates parent/admin UIDs (unrestricted) from child UIDs (enforced)', () => {
    const router = new UidPolicyRouter();
    router.registerAdmin(2001, 'parent_test');
    router.registerChild(2002, 'child-a', 'child_test');

    expect(router.classifyUid(2001)).toBe('ADMIN');
    expect(router.isEnforced(2001)).toBe(false);
    expect(router.classifyUid(2002)).toBe('CHILD');
    expect(router.isEnforced(2002)).toBe(true);
    expect(router.classifyUid(9999)).toBe('UNMANAGED');
    expect(router.isEnforced(9999)).toBe(false);
    expect(router.getEnforcedChildUids()).toEqual([2002]);
  });
});

describe('generateNftablesRuleset', () => {
  it('redirects UDP/53, blocks 853, QUIC UDP/443, and known DoH IPs for child UIDs only', () => {
    const rules = generateNftablesRuleset({
      childUids: [2002],
      adminUids: [2001],
      dnsFilterPort: 5353,
      blockDoh: true,
      blockQuic: true,
    });

    expect(rules).toContain('meta skuid 2001 return');
    expect(rules).toContain('meta skuid 2002 udp dport 53 ip daddr != 127.0.0.1 dnat to 127.0.0.1:5353');
    expect(rules).toContain('meta skuid 2002 tcp dport 853 reject');
    expect(rules).toContain('meta skuid 2002 udp dport 853 reject');
    expect(rules).toContain('meta skuid 2002 udp dport 443 reject');
    expect(rules).toContain('meta skuid 2002 ip daddr @doh_ipv4 tcp dport 443 reject');
    for (const ip of DEFAULT_DOH_IPV4_ENDPOINTS) {
      expect(rules).toContain(ip);
    }
  });
});

describe('scanChildProcesses', () => {
  it('scans a mock /proc directory and returns only child UID processes', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aq-proc-'));
    try {
      fs.mkdirSync(path.join(tmp, '101'));
      fs.writeFileSync(path.join(tmp, '101', 'status'), 'Name:\tfirefox\nUid:\t2002\t2002\t2002\t2002\n');
      fs.writeFileSync(path.join(tmp, '101', 'cmdline'), 'firefox\0https://example.com\0');

      fs.mkdirSync(path.join(tmp, '102'));
      fs.writeFileSync(path.join(tmp, '102', 'status'), 'Name:\tbash\nUid:\t2001\t2001\t2001\t2001\n');
      fs.writeFileSync(path.join(tmp, '102', 'cmdline'), 'bash\0');

      fs.mkdirSync(path.join(tmp, 'not-a-pid'));

      const procs = scanChildProcesses([2002], tmp);
      expect(procs).toHaveLength(1);
      expect(procs[0]).toEqual({
        pid: 101,
        uid: 2002,
        name: 'firefox',
        cmdline: 'firefox https://example.com',
      });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('OfflineLedger', () => {
  it('meters monotonically, persists across restart, and detects tampering', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aq-ledger-'));
    const ledgerPath = path.join(tmp, 'ledger.json');
    const secret = 'test-hmac-secret-key';
    try {
      let nowNs = 10_000_000_000n;
      const ledger1 = OfflineLedger.open({ filePath: ledgerPath, secret, nowNs: () => nowNs });
      ledger1.startSession(2002);
      nowNs += 45_000_000_000n;
      expect(ledger1.stopSession(2002)).toBe(45);

      // Simulate daemon restart — consumed time must NOT reset
      const ledger2 = OfflineLedger.open({ filePath: ledgerPath, secret, nowNs: () => nowNs });
      expect(ledger2.tamperDetected).toBe(false);
      expect(ledger2.getConsumedSeconds(2002)).toBe(45);

      ledger2.startSession(2002);
      nowNs += 15_000_000_000n;
      expect(ledger2.stopSession(2002)).toBe(60);

      // Tamper with sealed file directly
      const raw = JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) as { records: Array<{ consumedSeconds: number }> };
      raw.records[0]!.consumedSeconds = 0;
      fs.writeFileSync(ledgerPath, JSON.stringify(raw));

      const ledger3 = OfflineLedger.open({ filePath: ledgerPath, secret, nowNs: () => nowNs });
      expect(ledger3.tamperDetected).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('createIpcBridge', () => {
  it('returns 401 without valid bearer token and 200 with valid per-UID token', async () => {
    const tokenStore = new UidTokenStore();
    const childToken = tokenStore.issueToken(2002);
    const bridge = await createIpcBridge({
      host: '127.0.0.1',
      port: 0,
      tokenStore,
      onStatus: (uid) => ({ uid, enforced: true, consumedSeconds: 120 }),
    });

    try {
      const noAuth = await httpGet(bridge.port, '/status');
      expect(noAuth.status).toBe(401);

      const badAuth = await httpGet(bridge.port, '/status', { authorization: 'Bearer invalid' });
      expect(badAuth.status).toBe(401);

      const okAuth = await httpGet(bridge.port, '/status', { authorization: `Bearer ${childToken}` });
      expect(okAuth.status).toBe(200);
      expect(JSON.parse(okAuth.body)).toEqual({ uid: 2002, enforced: true, consumedSeconds: 120 });

      const health = await httpGet(bridge.port, '/health', { authorization: `Bearer ${childToken}` });
      expect(health.status).toBe(200);
      expect(JSON.parse(health.body)).toEqual({ ok: true, uid: 2002 });
    } finally {
      await bridge.close();
    }
  });

  it('refuses to bind to non-loopback addresses', async () => {
    await expect(
      createIpcBridge({ host: '0.0.0.0', port: 0, tokenStore: new UidTokenStore() }),
    ).rejects.toThrow(/loopback/);
  });
});

describe('systemd unit and installer script', () => {
  it('includes required hardening directives and valid bash paths', () => {
    const pkgRoot = path.resolve(__dirname, '..');
    const unit = fs.readFileSync(path.join(pkgRoot, 'systemd', 'aegisquest-daemon.service'), 'utf8');
    expect(unit).toContain('ProtectSystem=strict');
    expect(unit).toContain('ExecStart=');

    const script = fs.readFileSync(path.join(pkgRoot, 'scripts', 'install-linux-agent.sh'), 'utf8');
    expect(script).toContain('/etc/aegisquest');
    expect(script).toContain('/run/aegisquest');
  });
});
