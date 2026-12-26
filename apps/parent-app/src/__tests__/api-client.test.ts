import { describe, it, expect, vi } from 'vitest';
import { ParentApiClient, readDefaultBaseUrl } from '../lib/api-client';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function mockJsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

describe('ParentApiClient', () => {
  it('handles offline fallback gracefully when fetch throws', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNREFUSED')) as unknown as typeof fetch;
    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
    });

    const res = await client.health();
    expect(res.ok).toBe(false);
    expect(res.offline).toBe(true);
    expect(res.error).toContain('ECONNREFUSED');
  });

  it('logs in, persists token, and calls parent live endpoints with Bearer header', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(mockJsonResponse({ token: 'parent-jwt-123', userId: 'u1', familyId: 'f1' }))
      .mockResolvedValueOnce(mockJsonResponse({ code: 'AQ-9999', qrPayload: 'aegis://enroll/AQ-9999' }))
      .mockResolvedValueOnce(mockJsonResponse({ signature: 'ES256.sig.abc' }))
      .mockResolvedValueOnce(mockJsonResponse({ ok: true })) as unknown as typeof fetch;

    const storage = createMemoryStorage();
    const client = new ParentApiClient({ baseUrl: 'http://api.local:4000', fetchImpl, storage });

    const login = await client.login('parent@test.sk', 'secret123');
    expect(login.ok).toBe(true);
    expect(client.getToken()).toBe('parent-jwt-123');

    const enroll = await client.createEnrollToken('child-1', 'android');
    expect(enroll.ok).toBe(true);
    expect(enroll.data?.code).toBe('AQ-9999');

    const bg = await client.signBreakGlass('dev-1', 'nonce-42');
    expect(bg.ok).toBe(true);
    expect(bg.data?.signature).toBe('ES256.sig.abc');

    const svc = await client.updateServices({
      blockedServices: ['tiktok'],
      browserMode: 'BLOCKLIST_PLUS_SERVICES',
      allowlistDomains: ['khanacademy.org'],
      blockedDomains: [],
    });
    expect(svc.ok).toBe(true);

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://api.local:4000/api/devices/enroll-token',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer parent-jwt-123' }),
      }),
    );
  });

  it('seeds demo mode and subscribes to SSE realtime stream', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        mockJsonResponse({
          familyId: 'fam-demo',
          parentToken: 'demo-parent-tok',
          childToken: 'demo-child-tok',
        }),
      ) as unknown as typeof fetch;

    const received: string[] = [];
    let closed = false;
    const mockEventSource = {
      onopen: null as (() => void) | null,
      onerror: null as (() => void) | null,
      onmessage: null as ((ev: { data: string }) => void) | null,
      close: () => {
        closed = true;
      },
    };

    const client = new ParentApiClient({
      baseUrl: 'http://localhost:4000',
      fetchImpl,
      storage: createMemoryStorage(),
      eventSourceFactory: () => mockEventSource as unknown as EventSource,
    });

    const seeded = await client.seedDemo();
    expect(seeded.ok).toBe(true);
    expect(client.getToken()).toBe('demo-parent-tok');

    let connected = false;
    const unsub = client.subscribeRealtime(
      (ev) => received.push(ev.type),
      (st) => {
        connected = st;
      },
    );

    mockEventSource.onopen?.();
    expect(connected).toBe(true);
    mockEventSource.onmessage?.({ data: JSON.stringify({ type: 'QUEST_SUBMITTED' }) });
    expect(received).toEqual(['QUEST_SUBMITTED']);

    unsub();
    expect(closed).toBe(true);
    expect(connected).toBe(false);
  });

  it('resolves default backend URL dynamically from window.location.hostname', () => {
    const g = globalThis as unknown as {
      window?: { location?: { protocol?: string; hostname?: string } };
    };
    const prev = g.window;
    try {
      g.window = { location: { protocol: 'http:', hostname: '10.0.2.2' } };
      expect(readDefaultBaseUrl()).toBe('http://10.0.2.2:4000');

      g.window = { location: { protocol: 'http:', hostname: 'localhost' } };
      expect(readDefaultBaseUrl()).toBe('http://localhost:4000');

      delete g.window;
      expect(readDefaultBaseUrl()).toBe('http://localhost:4000');
    } finally {
      if (prev === undefined) delete g.window;
      else g.window = prev;
    }
  });
});
