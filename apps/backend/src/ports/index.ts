export type UserRole = 'PARENT' | 'CHILD' | 'DEVICE';

export interface AuthPrincipal {
  userId: string;
  familyId: string;
  role: UserRole;
  email?: string;
  childId?: string;
  deviceId?: string;
}

export interface IAuthProvider {
  hashPassword?(password: string): Promise<string>;
  verifyPassword?(password: string, hash: string): Promise<boolean>;
  issueToken?(principal: AuthPrincipal): Promise<string>;
  verifyToken(token: string): Promise<AuthPrincipal | null>;
}

export interface PushPayload {
  targetToken: string;
  title: string;
  body: string;
  actions?: string[];
  data?: Record<string, string>;
}

export interface IPushProvider {
  sendPush(payload: PushPayload): Promise<void>;
}

export interface IBlobStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}

export interface IRealtimeBus {
  publish(channel: string, event: unknown): Promise<void>;
  subscribe(channel: string, handler: (event: unknown) => void): () => void;
}
