import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { describe, it, expect, afterEach } from 'vitest';
import { verifyCanonicalJson } from '@aegisquest/shared-core';
import {
  buildServer,
  LocalPushAdapter,
  PgStore,
  type PgQueryClient,
} from '../src/index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aegis-backend-v1-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('@aegisquest/backend v1.0 runtime', () => {
  it('persists state atomically across restarts with LocalFileStore', async () => {
    const dir = makeTempDir();
    const dataFilePath = path.join(dir, 'store.json');
    const storageDir = path.join(dir, 'blobs');

    const app1 = await buildServer({ dataFilePath, storageDir });
    await app1.ready();
    const seeded = (await app1.inject({ method: 'POST', url: '/api/demo/seed' })).json();
    expect(seeded.seeded).toBe(true);
    expect(seeded.familyName).toBe('Novákovci');

    const updateRes = await app1.inject({
      method: 'POST',
      url: '/api/rules/services',
      headers: { authorization: `Bearer ${seeded.parentToken}` },
      payload: {
        blockedServices: ['tiktok', 'roblox', 'instagram'],
        browserMode: 'ALLOWLIST_ONLY',
        allowlist: ['wikipedia.org'],
      },
    });
    expect(updateRes.statusCode).toBe(200);
    await app1.close();

    // Reopen fresh server pointing at same file
    const app2 = await buildServer({ dataFilePath, storageDir });
    await app2.ready();
    try {
      const loginRes = await app2.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: seeded.parentEmail, password: seeded.parentPassword },
      });
      expect(loginRes.statusCode).toBe(200);
      const { token } = loginRes.json();

      const overview = (
        await app2.inject({
          method: 'GET',
          url: '/api/families/overview',
          headers: { authorization: `Bearer ${token}` },
        })
      ).json();
      expect(overview.family.familyName).toBe('Novákovci');
      expect(overview.rules.browserMode).toBe('ALLOWLIST_ONLY');
      expect(overview.rules.blockedServices).toContain('instagram');
      expect(overview.children[0].name).toBe('Alex');

      // Calling demo/seed again is idempotent
      const secondSeed = (await app2.inject({ method: 'POST', url: '/api/demo/seed' })).json();
      expect(secondSeed.seeded).toBe(false);
      expect(secondSeed.familyId).toBe(seeded.familyId);
    } finally {
      await app2.close();
    }
  });

  it('supports CORS preflight and headers for parent-app, child-launcher, and emulator', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    try {
      const preflight = await app.inject({
        method: 'OPTIONS',
        url: '/api/demo/seed',
        headers: { origin: 'http://localhost:5173' },
      });
      expect(preflight.statusCode).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(preflight.headers['access-control-allow-headers']).toContain('Authorization');
      expect(preflight.headers['access-control-allow-headers']).toContain('Content-Type');

      const health = await app.inject({
        method: 'GET',
        url: '/api/health',
        headers: { origin: 'http://localhost:5174' },
      });
      expect(health.statusCode).toBe(200);
      expect(health.headers['access-control-allow-origin']).toBe('http://localhost:5174');
    } finally {
      await app.close();
    }
  });

  it('enforces strict role isolation on /api/child/me and /api/families/overview', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    try {
      const seeded = (await app.inject({ method: 'POST', url: '/api/demo/seed' })).json();

      // Child cannot access parent overview
      const forbidden = await app.inject({
        method: 'GET',
        url: '/api/families/overview',
        headers: { authorization: `Bearer ${seeded.childToken}` },
      });
      expect(forbidden.statusCode).toBe(403);

      // Child /api/child/me exposes NO parent data
      const meRes = await app.inject({
        method: 'GET',
        url: '/api/child/me',
        headers: { authorization: `Bearer ${seeded.childToken}` },
      });
      expect(meRes.statusCode).toBe(200);
      const me = meRes.json();
      expect(me.child.name).toBe('Alex');
      expect(me.remainingSharedMinutes).toBeGreaterThan(0);
      expect(me.quests.length).toBeGreaterThan(0);
      expect(me.rewardItems.length).toBeGreaterThan(0);
      expect(me.users).toBeUndefined();
      expect(me.tamperEvents).toBeUndefined();
      expect(me.signingPrivateKeyPem).toBeUndefined();
      expect(JSON.stringify(me)).not.toContain('parent@novakovci.demo');
    } finally {
      await app.close();
    }
  });

  it('supports enroll-token exchange, signed /policy, and /sync deltas/tamper/GPS', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    try {
      const seeded = (await app.inject({ method: 'POST', url: '/api/demo/seed' })).json();

      const tokRes = await app.inject({
        method: 'POST',
        url: '/api/devices/enroll-token',
        headers: { authorization: `Bearer ${seeded.parentToken}` },
        payload: {
          childId: seeded.childId,
          platform: 'ANDROID',
          bindingMode: 'DEVICE_1_TO_1',
          displayName: 'Alex Tablet',
        },
      });
      expect(tokRes.statusCode).toBe(201);
      const { code, qrPayload } = tokRes.json();
      expect(code).toMatch(/^AEG-[A-F0-9]{8}$/);
      expect(JSON.parse(qrPayload).code).toBe(code);

      // Device exchanges code without parent Bearer token
      const enrollRes = await app.inject({
        method: 'POST',
        url: '/api/devices/enroll',
        payload: { code, platform: 'ANDROID', displayName: 'Alex Tablet' },
      });
      expect(enrollRes.statusCode).toBe(201);
      const enrolled = enrollRes.json();
      expect(enrolled.deviceToken).toBeTruthy();
      expect(
        verifyCanonicalJson(enrolled.snapshot, enrolled.signature, enrolled.serverPublicKeyPem),
      ).toBe(true);

      // Code reuse rejected with 409
      const reuse = await app.inject({
        method: 'POST',
        url: '/api/devices/enroll',
        payload: { code },
      });
      expect(reuse.statusCode).toBe(409);

      // Fetch signed policy with device token
      const policyRes = await app.inject({
        method: 'GET',
        url: `/api/devices/${enrolled.device.deviceId}/policy`,
        headers: { authorization: `Bearer ${enrolled.deviceToken}` },
      });
      expect(policyRes.statusCode).toBe(200);
      const policy = policyRes.json();
      expect(
        verifyCanonicalJson(policy.snapshot, policy.signature, policy.serverPublicKeyPem),
      ).toBe(true);

      // Sync offline deltas + tamper event + GPS ping
      const syncRes = await app.inject({
        method: 'POST',
        url: `/api/devices/${enrolled.device.deviceId}/sync`,
        headers: { authorization: `Bearer ${enrolled.deviceToken}` },
        payload: {
          usageDeltas: [{ category: 'SHARED', minutesDelta: 15 }],
          tamperEvents: [
            { eventType: 'VPN_DISCONNECT_ATTEMPT', severity: 'CRITICAL', details: { source: 'test' } },
          ],
          locationPing: { lat: 48.15, lng: 17.11, accuracyMeters: 10 },
        },
      });
      expect(syncRes.statusCode).toBe(200);
      const synced = syncRes.json();
      expect(synced.alerts).toContain('TAMPER:VPN_DISCONNECT_ATTEMPT');
      expect(
        verifyCanonicalJson(synced.snapshot, synced.signature, enrolled.serverPublicKeyPem),
      ).toBe(true);

      const overview = (
        await app.inject({
          method: 'GET',
          url: '/api/families/overview',
          headers: { authorization: `Bearer ${seeded.parentToken}` },
        })
      ).json();
      expect(overview.tamperEvents.length).toBeGreaterThanOrEqual(1);
    } finally {
      await app.close();
    }
  });

  it('broadcasts live SSE events on /api/realtime/stream', async () => {
    const app = await buildServer({ useInMemoryDb: true });
    await app.ready();
    const baseUrl = await app.listen({ port: 0, host: '127.0.0.1' });

    try {
      const seeded = (await app.inject({ method: 'POST', url: '/api/demo/seed' })).json();
      const received: string[] = [];

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('SSE timeout')), 3000);
        const req = http.get(
          `${baseUrl}/api/realtime/stream?token=${encodeURIComponent(seeded.parentToken)}`,
          (res) => {
            expect(res.statusCode).toBe(200);
            expect(res.headers['content-type']).toContain('text/event-stream');
            let buf = '';
            res.on('data', async (chunk) => {
              buf += chunk.toString('utf8');
              received.push(chunk.toString('utf8'));
              if (buf.includes('event: connected') && !buf.includes('RULES_UPDATED')) {
                await app.inject({
                  method: 'POST',
                  url: '/api/rules/services',
                  headers: { authorization: `Bearer ${seeded.parentToken}` },
                  payload: { blockedServices: ['tiktok'] },
                });
              }
              if (buf.includes('RULES_UPDATED')) {
                clearTimeout(timer);
                req.destroy();
                resolve();
              }
            });
          },
        );
        req.on('error', (err) => {
          if (received.join('').includes('RULES_UPDATED')) return;
          clearTimeout(timer);
          reject(err);
        });
      });

      expect(received.join('')).toContain('RULES_UPDATED');
    } finally {
      await app.close();
    }
  });

  it('wires PgStore adapter, push webhook hook, and per-IP rate limiter', async () => {
    // PgStore mocked client
    const queries: string[] = [];
    const mockClient: PgQueryClient = {
      async query(text) {
        queries.push(text);
        return { rows: [], rowCount: 1 };
      },
    };
    const pg = new PgStore('postgres://user:pass@localhost:5432/aegis', mockClient);
    await pg.initSchema();
    expect(queries[0]).toContain('CREATE TABLE families');
    await pg.eraseFamily('fam-1');
    expect(queries[1]).toContain('DELETE FROM families');

    // Push webhook hook
    const calls: Array<{ url: string; body: string }> = [];
    const push = new LocalPushAdapter({
      webhookUrl: 'http://push.local/hook',
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: String(url), body: String(init?.body ?? '') });
        return new Response('ok', { status: 200 });
      }) as typeof fetch,
    });
    await push.sendPush({ targetToken: 't1', title: 'Alert', body: 'Test' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://push.local/hook');
    expect(JSON.parse(calls[0].body).title).toBe('Alert');

    // Per-IP rate limiter
    const limited = await buildServer({ useInMemoryDb: true, rateLimitMax: 2, rateLimitWindowMs: 5000 });
    await limited.ready();
    try {
      expect((await limited.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
      expect((await limited.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
      const r3 = await limited.inject({ method: 'GET', url: '/api/health' });
      expect(r3.statusCode).toBe(429);
      expect(r3.json().error).toBe('RATE_LIMITED');
    } finally {
      await limited.close();
    }
  });
});
