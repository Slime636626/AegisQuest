import type {
  AuthPrincipal,
  IAuthProvider,
  IBlobStorage,
  IPushProvider,
  PushPayload,
} from '../../ports/index.js';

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
