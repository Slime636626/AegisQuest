import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AuthPrincipal,
  IAuthProvider,
  IBlobStorage,
  IPushProvider,
  IRealtimeBus,
  PushPayload,
} from '../../ports/index.js';

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export class LocalAuthAdapter implements IAuthProvider {
  private readonly secret: string;

  constructor(secret?: string) {
    this.secret = secret ?? process.env.AEGIS_JWT_SECRET ?? crypto.randomBytes(32).toString('hex');
  }

  async hashPassword(password: string): Promise<string> {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `scrypt:${salt}:${derived}`;
  }

  async verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const [algo, salt, hexHash] = storedHash.split(':');
    if (algo !== 'scrypt' || !salt || !hexHash) return false;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  async issueToken(principal: AuthPrincipal): Promise<string> {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const nowSec = Math.floor(Date.now() / 1000);
    const payload = base64UrlEncode(
      JSON.stringify({
        ...principal,
        iat: nowSec,
        exp: nowSec + 60 * 60 * 24 * 7,
      }),
    );
    const sig = crypto
      .createHmac('sha256', this.secret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    return `${header}.${payload}.${sig}`;
  }

  async verifyToken(token: string): Promise<AuthPrincipal | null> {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.secret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(base64UrlDecode(payload)) as AuthPrincipal & { exp?: number };
      if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
      return {
        userId: parsed.userId,
        familyId: parsed.familyId,
        role: parsed.role,
        email: parsed.email,
        childId: parsed.childId,
        deviceId: parsed.deviceId,
      };
    } catch {
      return null;
    }
  }
}

export interface LocalPushAdapterOptions {
  webhookUrl?: string;
  fetchImpl?: typeof fetch;
}

export class LocalPushAdapter implements IPushProvider {
  public readonly sent: PushPayload[] = [];
  private readonly webhookUrl?: string;
  private readonly fetchImpl?: typeof fetch;

  constructor(opts: LocalPushAdapterOptions = {}) {
    this.webhookUrl = opts.webhookUrl ?? process.env.AEGIS_PUSH_WEBHOOK_URL;
    this.fetchImpl = opts.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined);
  }

  async sendPush(payload: PushPayload): Promise<void> {
    this.sent.push(payload);
    if (!this.webhookUrl || !this.fetchImpl) return;
    try {
      await this.fetchImpl(this.webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          target: payload.targetToken,
          title: payload.title,
          message: payload.body,
          actions: payload.actions ?? [],
          data: payload.data ?? {},
        }),
      });
    } catch {
      // Push webhook delivery is best-effort; never fail the primary API mutation.
    }
  }
}

export class InMemoryBlobStorage implements IBlobStorage {
  private readonly store = new Map<string, { data: Buffer; contentType: string }>();

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    this.store.set(key, { data: Buffer.from(data), contentType });
  }

  async get(key: string): Promise<Buffer | null> {
    return this.store.get(key)?.data ?? null;
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export class LocalDiskBlobStorage implements IBlobStorage {
  constructor(private readonly baseDir: string) {}

  private resolveKey(key: string): string {
    const safeKey = path.basename(key);
    return path.join(this.baseDir, safeKey);
  }

  async put(key: string, data: Buffer, _contentType: string): Promise<void> {
    await fs.mkdir(this.baseDir, { recursive: true });
    await fs.writeFile(this.resolveKey(key), data);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await fs.readFile(this.resolveKey(key));
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.resolveKey(key), { force: true });
  }
}

export class LocalRealtimeBus implements IRealtimeBus {
  private readonly listeners = new Map<string, Set<(event: unknown) => void>>();

  async publish(channel: string, event: unknown): Promise<void> {
    const subs = this.listeners.get(channel);
    if (!subs) return;
    for (const handler of subs) {
      handler(event);
    }
  }

  subscribe(channel: string, handler: (event: unknown) => void): () => void {
    let subs = this.listeners.get(channel);
    if (!subs) {
      subs = new Set();
      this.listeners.set(channel, subs);
    }
    subs.add(handler);
    return () => {
      subs?.delete(handler);
    };
  }
}
