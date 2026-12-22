import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { signBreakGlassChallenge, signCanonicalJson } from '@aegisquest/shared-core';
import type {
  AuthPrincipal,
  IAuthProvider,
  IBlobStorage,
  IPushProvider,
  IRealtimeBus,
} from './ports/index.js';
import {
  InMemoryBlobStorage,
  LocalAuthAdapter,
  LocalDiskBlobStorage,
  LocalPushAdapter,
  LocalRealtimeBus,
} from './adapters/local/index.js';
import { AegisStore } from './db/store.js';
import type { BindingMode } from './db/schema.js';

export interface AegisContext {
  store: AegisStore;
  auth: IAuthProvider;
  push: IPushProvider;
  storage: IBlobStorage;
  bus: IRealtimeBus;
}

export interface BuildServerOptions {
  useInMemoryDb?: boolean;
  storageDir?: string;
  authProvider?: IAuthProvider;
  pushProvider?: IPushProvider;
  storageProvider?: IBlobStorage;
  realtimeBus?: IRealtimeBus;
}

export interface InjectRequest {
  method: string;
  url: string;
  headers?: Record<string, string | undefined>;
  payload?: unknown;
}

export interface InjectResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  json: <T = any>() => T;
}

export interface AegisServer {
  aegisCtx: AegisContext;
  ready: () => Promise<void>;
  close: () => Promise<void>;
  listen: (opts: { port: number; host?: string }) => Promise<string>;
  address: () => AddressInfo | string | null;
  inject: (req: InjectRequest) => Promise<InjectResponse>;
}

interface HttpResult {
  statusCode: number;
  body: unknown;
  headers?: Record<string, string>;
}

function normalizeHeaders(headers?: Record<string, string | string[] | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  for (const [k, v] of Object.entries(headers)) {
    if (typeof v === 'string') out[k.toLowerCase()] = v;
    else if (Array.isArray(v) && v.length > 0) out[k.toLowerCase()] = v[0];
  }
  return out;
}

function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const pParts = pattern.split('/').filter(Boolean);
  const aParts = pathname.split('/').filter(Boolean);
  if (pParts.length !== aParts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pParts.length; i++) {
    if (pParts[i].startsWith(':')) {
      params[pParts[i].slice(1)] = decodeURIComponent(aParts[i]);
    } else if (pParts[i] !== aParts[i]) {
      return null;
    }
  }
  return params;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function buildServer(opts: BuildServerOptions = {}): Promise<AegisServer> {
  const store = new AegisStore();
  const auth: IAuthProvider = opts.authProvider ?? new LocalAuthAdapter();
  const push: IPushProvider = opts.pushProvider ?? new LocalPushAdapter();
  const storage: IBlobStorage =
    opts.storageProvider ??
    (opts.useInMemoryDb
      ? new InMemoryBlobStorage()
      : new LocalDiskBlobStorage(opts.storageDir ?? './data/blobs'));
  const bus: IRealtimeBus = opts.realtimeBus ?? new LocalRealtimeBus();

  const aegisCtx: AegisContext = { store, auth, push, storage, bus };

  const localAuth = auth as Partial<LocalAuthAdapter>;

  async function requireAuth(headers: Record<string, string>): Promise<AuthPrincipal | null> {
    const raw = headers['authorization'];
    if (!raw || !raw.startsWith('Bearer ')) return null;
    const token = raw.slice('Bearer '.length).trim();
    if (!token) return null;
    return auth.verifyToken(token);
  }

  async function handleRequest(
    methodRaw: string,
    urlRaw: string,
    headersRaw: Record<string, string>,
    rawBody: unknown,
  ): Promise<HttpResult> {
    const method = methodRaw.toUpperCase();
    const parsedUrl = new URL(urlRaw, 'http://localhost');
    const pathname = parsedUrl.pathname;
    const body = asRecord(rawBody);

    // Health check
    if (method === 'GET' && pathname === '/api/health') {
      return { statusCode: 200, body: { ok: true, service: 'aegisquest-backend' } };
    }

    // Auth: register family + primary parent
    if (method === 'POST' && pathname === '/api/auth/register') {
      const familyName = String(body.familyName ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (!familyName || !email || password.length < 6) {
        return { statusCode: 400, body: { error: 'INVALID_REGISTRATION' } };
      }
      if (store.findUserByEmail(email)) {
        return { statusCode: 409, body: { error: 'EMAIL_EXISTS' } };
      }
      const passwordHash = localAuth.hashPassword
        ? await localAuth.hashPassword(password)
        : password;
      const family = store.createFamily(familyName);
      const user = store.createUser({
        familyId: family.familyId,
        email,
        passwordHash,
        role: 'PARENT',
        pushToken: typeof body.pushToken === 'string' ? body.pushToken : undefined,
      });
      const token = localAuth.issueToken
        ? await localAuth.issueToken({
            userId: user.userId,
            familyId: family.familyId,
            role: 'PARENT',
            email: user.email,
          })
        : '';
      return {
        statusCode: 201,
        body: {
          token,
          userId: user.userId,
          familyId: family.familyId,
          signingPublicKeyPem: family.signingPublicKeyPem,
        },
      };
    }

    // Auth: login
    if (method === 'POST' && pathname === '/api/auth/login') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const user = store.findUserByEmail(email);
      if (!user) return { statusCode: 401, body: { error: 'INVALID_CREDENTIALS' } };
      const ok = localAuth.verifyPassword
        ? await localAuth.verifyPassword(password, user.passwordHash)
        : password === user.passwordHash;
      if (!ok) return { statusCode: 401, body: { error: 'INVALID_CREDENTIALS' } };
      const token = localAuth.issueToken
        ? await localAuth.issueToken({
            userId: user.userId,
            familyId: user.familyId,
            role: user.role,
            email: user.email,
          })
        : '';
      return { statusCode: 200, body: { token, userId: user.userId, familyId: user.familyId } };
    }

    // Authenticated endpoints below
    const principal = await requireAuth(headersRaw);
    if (!principal) {
      return { statusCode: 401, body: { error: 'UNAUTHORIZED' } };
    }

    // Co-parent invite/creation
    if (method === 'POST' && pathname === '/api/families/co-parent') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (!email || password.length < 6) {
        return { statusCode: 400, body: { error: 'INVALID_INPUT' } };
      }
      if (store.findUserByEmail(email)) {
        return { statusCode: 409, body: { error: 'EMAIL_EXISTS' } };
      }
      const passwordHash = localAuth.hashPassword
        ? await localAuth.hashPassword(password)
        : password;
      const user = store.createUser({
        familyId: principal.familyId,
        email,
        passwordHash,
        role: 'PARENT',
        pushToken: typeof body.pushToken === 'string' ? body.pushToken : undefined,
      });
      const token = localAuth.issueToken
        ? await localAuth.issueToken({
            userId: user.userId,
            familyId: principal.familyId,
            role: 'PARENT',
            email: user.email,
          })
        : '';
      return {
        statusCode: 201,
        body: { token, userId: user.userId, familyId: principal.familyId },
      };
    }

    // Create child
    if (method === 'POST' && pathname === '/api/families/children') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const name = String(body.name ?? '').trim();
      const age = Number(body.age);
      if (!name || !Number.isFinite(age) || age < 1 || age > 21) {
        return { statusCode: 400, body: { error: 'INVALID_CHILD' } };
      }
      const child = store.createChild({ familyId: principal.familyId, name, age });
      const childToken = localAuth.issueToken
        ? await localAuth.issueToken({
            userId: child.childId,
            familyId: principal.familyId,
            role: 'CHILD',
            childId: child.childId,
          })
        : '';
      return { statusCode: 201, body: { ...child, childToken } };
    }

    // Get child profile
    const childParams = matchPath('/api/families/children/:childId', pathname);
    if (method === 'GET' && childParams) {
      const child = store.children.get(childParams.childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== child.childId) {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      return { statusCode: 200, body: child };
    }

    // Create quest
    if (method === 'POST' && pathname === '/api/quests') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const childId = String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const title = String(body.title ?? '').trim();
      const type = String(body.type ?? 'CHORE') as 'CHORE' | 'HOMEWORK' | 'READING' | 'EXERCISE' | 'HABIT';
      const xpReward = Number(body.xpReward ?? 0);
      const coinsReward = Number(body.coinsReward ?? 0);
      if (!title || xpReward < 0 || coinsReward < 0) {
        return { statusCode: 400, body: { error: 'INVALID_QUEST' } };
      }
      const quest = {
        questId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        title,
        type,
        xpReward,
        coinsReward,
        active: true,
        createdAt: new Date().toISOString(),
      };
      store.quests.set(quest.questId, quest);
      return { statusCode: 201, body: quest };
    }

    // List quests
    if (method === 'GET' && pathname === '/api/quests') {
      const quests = [...store.quests.values()].filter(
        (q) =>
          q.familyId === principal.familyId &&
          (principal.role !== 'CHILD' || q.childId === principal.childId),
      );
      return { statusCode: 200, body: { quests } };
    }

    // Submit quest (child or parent)
    const submitParams = matchPath('/api/quests/:questId/submit', pathname);
    if (method === 'POST' && submitParams) {
      const quest = store.quests.get(submitParams.questId);
      if (!quest || quest.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'QUEST_NOT_FOUND' } };
      }
      if (principal.role === 'CHILD' && principal.childId !== quest.childId) {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }

      const submissionId = crypto.randomUUID();
      const submittedAt =
        typeof body.submittedAt === 'string' ? body.submittedAt : new Date().toISOString();

      let proofStorageKey: string | undefined;
      let proofMime: string | undefined;
      if (typeof body.proofBase64 === 'string' && body.proofBase64.length > 0) {
        proofMime = typeof body.proofMime === 'string' ? body.proofMime : 'application/octet-stream';
        const ext = proofMime === 'image/jpeg' ? 'jpg' : proofMime === 'image/png' ? 'png' : 'bin';
        proofStorageKey = `proof-${submissionId}.${ext}`;
        const buf = Buffer.from(body.proofBase64, 'base64');
        await storage.put(proofStorageKey, buf, proofMime);
        store.proofBlobs.set(proofStorageKey, {
          storageKey: proofStorageKey,
          familyId: principal.familyId,
          submissionId,
          mime: proofMime,
          createdAt: submittedAt,
        });
      }

      const submission = {
        submissionId,
        familyId: principal.familyId,
        questId: quest.questId,
        childId: quest.childId,
        status: 'PENDING' as const,
        note: typeof body.note === 'string' ? body.note : undefined,
        proofStorageKey,
        proofMime,
        proofCreatedAt: proofStorageKey ? submittedAt : undefined,
        submittedAt,
      };
      store.submissions.set(submissionId, submission);

      // Notify all parents in the family
      const parents = store.listParents(principal.familyId);
      for (const parent of parents) {
        await push.sendPush({
          targetToken: parent.pushToken ?? `parent-${parent.userId}`,
          title: 'AegisQuest: Quest Submitted',
          body: `${quest.title} is ready for review.`,
          actions: ['APPROVE', 'REJECT'],
          data: { questId: quest.questId, submissionId },
        });
      }
      await bus.publish(`family:${principal.familyId}`, {
        type: 'QUEST_SUBMITTED',
        questId: quest.questId,
        submissionId,
      });

      return { statusCode: 201, body: submission };
    }

    // Atomic quest submission review (exactly one 200, concurrent second returns 409)
    const reviewParams = matchPath('/api/quests/:questId/submissions/:submissionId/review', pathname);
    if (method === 'POST' && reviewParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const decisionRaw = String(body.decision ?? '').toUpperCase();
      if (decisionRaw !== 'APPROVE' && decisionRaw !== 'REJECT') {
        return { statusCode: 400, body: { error: 'INVALID_DECISION' } };
      }

      const result = store.reviewSubmissionAtomic({
        familyId: principal.familyId,
        questId: reviewParams.questId,
        submissionId: reviewParams.submissionId,
        reviewerUserId: principal.userId,
        decision: decisionRaw,
        comment: typeof body.comment === 'string' ? body.comment : undefined,
      });

      if (!result.ok) {
        if (result.code === 'CONFLICT') {
          return {
            statusCode: 409,
            body: { error: 'ALREADY_REVIEWED', status: result.status },
          };
        }
        return { statusCode: 404, body: { error: 'NOT_FOUND' } };
      }

      await bus.publish(`family:${principal.familyId}`, {
        type: 'QUEST_REVIEWED',
        submissionId: result.submission.submissionId,
        status: result.submission.status,
      });

      return {
        statusCode: 200,
        body: {
          submission: result.submission,
          child: result.child,
          leveledUp: result.leveledUp,
        },
      };
    }

    // Reward shop: create item
    if (method === 'POST' && pathname === '/api/shop/items') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const title = String(body.title ?? '').trim();
      const kind = String(body.kind ?? 'SYSTEM_BONUS_MINUTES') as
        | 'SYSTEM_BONUS_MINUTES'
        | 'SYSTEM_BEDTIME_EXTENSION'
        | 'REAL_WORLD';
      const costCoins = Number(body.costCoins);
      const dailyCapPerChild = Number(body.dailyCapPerChild ?? 1);
      if (!title || !Number.isFinite(costCoins) || costCoins <= 0) {
        return { statusCode: 400, body: { error: 'INVALID_ITEM' } };
      }
      const item = {
        id: crypto.randomUUID(),
        familyId: principal.familyId,
        title,
        kind,
        costCoins,
        dailyCapPerChild,
        minutesDelta: typeof body.minutesDelta === 'number' ? body.minutesDelta : undefined,
      };
      store.rewardItems.set(item.id, item);
      return { statusCode: 201, body: item };
    }

    // Reward shop: redeem item
    if (method === 'POST' && pathname === '/api/shop/redeem') {
      const childId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '');
      const itemId = String(body.itemId ?? '');
      const result = store.redeemRewardAtomic({
        familyId: principal.familyId,
        childId,
        itemId,
      });
      if (!result.ok) {
        if (result.code === 'NOT_FOUND') return { statusCode: 404, body: { error: 'NOT_FOUND' } };
        return {
          statusCode: 400,
          body: { error: result.code, remainingCoins: result.remainingCoins },
        };
      }
      return { statusCode: 200, body: result };
    }

    // Location ping
    if (method === 'POST' && pathname === '/api/location/ping') {
      const childId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { statusCode: 400, body: { error: 'INVALID_COORDS' } };
      }
      const ping = {
        pingId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        lat,
        lng,
        accuracyMeters: typeof body.accuracyMeters === 'number' ? body.accuracyMeters : undefined,
        recordedAt: typeof body.recordedAt === 'string' ? body.recordedAt : new Date().toISOString(),
      };
      store.locationPings.push(ping);
      return { statusCode: 201, body: ping };
    }

    // GDPR export
    if (method === 'GET' && pathname === '/api/gdpr/export') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      return { statusCode: 200, body: store.exportFamilyData(principal.familyId) };
    }

    // GDPR erase (right to be forgotten)
    if (method === 'DELETE' && pathname === '/api/gdpr/erase') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const keysToDelete = store.eraseFamilyData(principal.familyId);
      for (const key of keysToDelete) {
        await storage.delete(key);
      }
      return { statusCode: 200, body: { ok: true, deletedBlobs: keysToDelete.length } };
    }

    // Device enroll
    if (method === 'POST' && pathname === '/api/devices/enroll') {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const childId = String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const bindingMode = String(body.bindingMode ?? 'DEVICE_1_TO_1') as BindingMode;
      if (!['DEVICE_1_TO_1', 'OS_USER_SID', 'OS_USER_UID'].includes(bindingMode)) {
        return { statusCode: 400, body: { error: 'INVALID_BINDING_MODE' } };
      }
      const device = {
        deviceId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        platform: (String(body.platform ?? 'LINUX').toUpperCase()) as
          | 'ANDROID'
          | 'IOS'
          | 'WINDOWS'
          | 'MACOS'
          | 'LINUX'
          | 'CHROMEOS'
          | 'TV',
        bindingMode,
        osSubjectId: typeof body.osSubjectId === 'string' ? body.osSubjectId : undefined,
        displayName: String(body.displayName ?? 'Device').trim(),
        publicKeyPem: typeof body.publicKeyPem === 'string' ? body.publicKeyPem : undefined,
        createdAt: new Date().toISOString(),
      };
      store.devices.set(device.deviceId, device);
      return { statusCode: 201, body: device };
    }

    // Device sync (returns ES256-signed policy snapshot)
    const syncParams = matchPath('/api/devices/:id/sync', pathname);
    if (method === 'POST' && syncParams) {
      const device = store.devices.get(syncParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const family = store.families.get(principal.familyId);
      if (!family) return { statusCode: 404, body: { error: 'FAMILY_NOT_FOUND' } };

      device.lastSyncAt = new Date().toISOString();
      const snapshot = {
        schemaVersion: '1.0.0',
        familyId: device.familyId,
        deviceId: device.deviceId,
        childId: device.childId,
        bindingMode: device.bindingMode,
        issuedAt: device.lastSyncAt,
      };
      const signature = signCanonicalJson(snapshot, family.signingPrivateKeyPem);
      return { statusCode: 200, body: { snapshot, signature } };
    }

    // Break-glass challenge signing (parent only)
    const bgParams = matchPath('/api/devices/:id/break-glass/sign', pathname);
    if (method === 'POST' && bgParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const device = store.devices.get(bgParams.id);
      if (!device || device.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'DEVICE_NOT_FOUND' } };
      }
      const family = store.families.get(principal.familyId);
      if (!family) return { statusCode: 404, body: { error: 'FAMILY_NOT_FOUND' } };
      const nonce = String(body.nonce ?? '').trim();
      if (!nonce) return { statusCode: 400, body: { error: 'MISSING_NONCE' } };
      const signature = signBreakGlassChallenge(device.deviceId, nonce, family.signingPrivateKeyPem);
      return { statusCode: 200, body: { deviceId: device.deviceId, nonce, signature } };
    }

    // Exception request
    if (method === 'POST' && pathname === '/api/exceptions/request') {
      const childId =
        principal.role === 'CHILD' && principal.childId
          ? principal.childId
          : String(body.childId ?? '');
      const child = store.children.get(childId);
      if (!child || child.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'CHILD_NOT_FOUND' } };
      }
      const reason = String(body.reason ?? '').trim();
      const requestedMinutes = Number(body.requestedMinutes ?? 15);
      if (!reason || !Number.isFinite(requestedMinutes) || requestedMinutes <= 0) {
        return { statusCode: 400, body: { error: 'INVALID_REQUEST' } };
      }
      const exception = {
        exceptionId: crypto.randomUUID(),
        familyId: principal.familyId,
        childId,
        deviceId: typeof body.deviceId === 'string' ? body.deviceId : undefined,
        reason,
        requestedMinutes,
        status: 'PENDING' as const,
        createdAt: new Date().toISOString(),
      };
      store.exceptionRequests.set(exception.exceptionId, exception);
      return { statusCode: 201, body: exception };
    }

    // Exception review
    const excParams = matchPath('/api/exceptions/:id/review', pathname);
    if (method === 'POST' && excParams) {
      if (principal.role !== 'PARENT') {
        return { statusCode: 403, body: { error: 'FORBIDDEN' } };
      }
      const exc = store.exceptionRequests.get(excParams.id);
      if (!exc || exc.familyId !== principal.familyId) {
        return { statusCode: 404, body: { error: 'NOT_FOUND' } };
      }
      if (exc.status !== 'PENDING') {
        return { statusCode: 409, body: { error: 'ALREADY_REVIEWED' } };
      }
      const decision = String(body.decision ?? '').toUpperCase();
      if (decision !== 'APPROVE' && decision !== 'REJECT') {
        return { statusCode: 400, body: { error: 'INVALID_DECISION' } };
      }
      exc.status = decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      exc.reviewedAt = new Date().toISOString();
      return { statusCode: 200, body: exc };
    }

    return { statusCode: 404, body: { error: 'ROUTE_NOT_FOUND' } };
  }

  const httpServer = http.createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      let parsedBody: unknown = undefined;
      if (rawText.length > 0) {
        try {
          parsedBody = JSON.parse(rawText);
        } catch {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: 'INVALID_JSON' }));
          return;
        }
      }

      const result = await handleRequest(
        req.method ?? 'GET',
        req.url ?? '/',
        normalizeHeaders(req.headers),
        parsedBody,
      );
      res.writeHead(result.statusCode, {
        'content-type': 'application/json',
        ...(result.headers ?? {}),
      });
      res.end(JSON.stringify(result.body));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'INTERNAL_ERROR';
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: msg }));
    }
  });

  return {
    aegisCtx,
    async ready() {
      // No async plugin graph to boot; kept for Fastify compatibility.
    },
    async close() {
      if (!httpServer.listening) return;
      await new Promise<void>((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
      });
    },
    async listen({ port, host = '0.0.0.0' }) {
      await new Promise<void>((resolve) => {
        httpServer.listen(port, host, () => resolve());
      });
      const addr = httpServer.address();
      if (addr && typeof addr === 'object') {
        return `http://${addr.address}:${addr.port}`;
      }
      return String(addr ?? '');
    },
    address() {
      return httpServer.address();
    },
    async inject(req: InjectRequest): Promise<InjectResponse> {
      const headers = normalizeHeaders(req.headers);
      const result = await handleRequest(req.method, req.url, headers, req.payload);
      const bodyStr = JSON.stringify(result.body);
      return {
        statusCode: result.statusCode,
        headers: { 'content-type': 'application/json', ...(result.headers ?? {}) },
        body: bodyStr,
        json<T = any>() {
          return JSON.parse(bodyStr) as T;
        },
      };
    },
  };
}
