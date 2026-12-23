import fs from 'node:fs';
import path from 'node:path';
import type {
  AuthPrincipal,
  IAuthProvider,
  IBlobStorage,
  IPushProvider,
  PushPayload,
} from '../../ports/index.js';

export type StorageProviderKind = 'local' | 'firebase';

export interface FirebaseRuntimeConfig {
  projectId?: string;
  serviceAccountPath?: string;
  serviceAccountPresent: boolean;
  configured: boolean;
  storageProvider: StorageProviderKind;
  mode: 'firebase' | 'local';
}

/**
 * Reads Firebase configuration from environment variables without ever
 * logging secret contents. Gracefully falls back to local mode when the
 * service account JSON has not been placed into apps/backend/secrets/.
 */
export function loadFirebaseRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
): FirebaseRuntimeConfig {
  const projectId = env.FIREBASE_PROJECT_ID?.trim() || undefined;
  const serviceAccountPath = env.FIREBASE_SERVICE_ACCOUNT_PATH?.trim() || undefined;
  const resolvedPath = serviceAccountPath ? path.resolve(serviceAccountPath) : undefined;
  const serviceAccountPresent = Boolean(resolvedPath && fs.existsSync(resolvedPath));
  const rawStorage = (env.STORAGE_PROVIDER ?? 'local').trim().toLowerCase();
  const storageProvider: StorageProviderKind =
    rawStorage === 'firebase' || rawStorage === 'gcs' ? 'firebase' : 'local';
  const configured = Boolean(projectId && serviceAccountPresent);
  return {
    projectId,
    serviceAccountPath,
    serviceAccountPresent,
    configured,
    storageProvider,
    mode: configured ? 'firebase' : 'local',
  };
}

export interface FirebaseDecodedToken {
  uid: string;
  email?: string;
  familyId?: string;
  role?: 'PARENT' | 'CHILD' | 'DEVICE';
  childId?: string;
  [key: string]: unknown;
}

export interface FirebaseAuthClient {
  verifyIdToken: (token: string) => Promise<FirebaseDecodedToken>;
}

export class FirebaseAuthAdapter implements IAuthProvider {
  constructor(private readonly client: FirebaseAuthClient) {}

  async verifyToken(token: string): Promise<AuthPrincipal | null> {
    try {
      const decoded = await this.client.verifyIdToken(token);
      if (!decoded?.uid) return null;
      return {
        userId: decoded.uid,
        familyId: typeof decoded.familyId === 'string' ? decoded.familyId : '',
        role: decoded.role ?? 'PARENT',
        email: typeof decoded.email === 'string' ? decoded.email : undefined,
        childId: typeof decoded.childId === 'string' ? decoded.childId : undefined,
      };
    } catch {
      return null;
    }
  }
}

export interface FirestoreRestOptions {
  projectId: string;
  getAccessToken: () => Promise<string>;
  databaseId?: string;
  fetchImpl?: typeof fetch;
}

export interface IFirestoreRestClient {
  getDocument: (docPath: string) => Promise<Record<string, unknown> | null>;
  setDocument: (docPath: string, fields: Record<string, unknown>) => Promise<boolean>;
  deleteDocument: (docPath: string) => Promise<boolean>;
}

export function createFirestoreRestClient(opts: FirestoreRestOptions): IFirestoreRestClient {
  const databaseId = opts.databaseId ?? '(default)';
  const fetchImpl = opts.fetchImpl ?? fetch;
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    opts.projectId,
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  const encodeValue = (val: unknown): Record<string, unknown> => {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') {
      return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    }
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) {
      return { arrayValue: { values: val.map(encodeValue) } };
    }
    if (typeof val === 'object') {
      const fields: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        fields[k] = encodeValue(v);
      }
      return { mapValue: { fields } };
    }
    return { stringValue: String(val) };
  };

  return {
    async getDocument(docPath: string): Promise<Record<string, unknown> | null> {
      const token = await opts.getAccessToken();
      const res = await fetchImpl(`${baseUrl}/${docPath.replace(/^\/+/, '')}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (res.status === 404) return null;
      if (!res.ok) return null;
      return (await res.json()) as Record<string, unknown>;
    },
    async setDocument(docPath: string, fields: Record<string, unknown>): Promise<boolean> {
      const token = await opts.getAccessToken();
      const encoded: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) {
        encoded[k] = encodeValue(v);
      }
      const res = await fetchImpl(`${baseUrl}/${docPath.replace(/^\/+/, '')}`, {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ fields: encoded }),
      });
      return res.ok;
    },
    async deleteDocument(docPath: string): Promise<boolean> {
      const token = await opts.getAccessToken();
      const res = await fetchImpl(`${baseUrl}/${docPath.replace(/^\/+/, '')}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${token}` },
      });
      return res.ok || res.status === 404;
    },
  };
}

export interface FcmMessagingClient {
  send: (message: Record<string, unknown>) => Promise<string>;
}

export class FcmPushAdapter implements IPushProvider {
  constructor(private readonly client: FcmMessagingClient) {}

  async sendPush(payload: PushPayload): Promise<void> {
    await this.client.send({
      token: payload.targetToken,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: {
        ...(payload.data ?? {}),
        ...(payload.actions ? { actions: JSON.stringify(payload.actions) } : {}),
      },
    });
  }
}

export interface GcsStorageClient {
  put: (key: string, data: Buffer, contentType: string) => Promise<void>;
  get: (key: string) => Promise<Buffer | null>;
  delete: (key: string) => Promise<void>;
}

export class GcsBlobStorage implements IBlobStorage {
  constructor(private readonly client: GcsStorageClient) {}

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    await this.client.put(key, data, contentType);
  }

  async get(key: string): Promise<Buffer | null> {
    return this.client.get(key);
  }

  async delete(key: string): Promise<void> {
    await this.client.delete(key);
  }
}
