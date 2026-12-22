import crypto from 'node:crypto';
import http from 'node:http';

export class UidTokenStore {
  private readonly tokenByUid = new Map<number, string>();

  issueToken(uid: number): string {
    const token = crypto.randomBytes(32).toString('base64url');
    this.tokenByUid.set(uid, token);
    return token;
  }

  revokeToken(uid: number): void {
    this.tokenByUid.delete(uid);
  }

  verifyToken(presentedToken: string): number | null {
    if (!presentedToken) return null;
    const presentedBuf = Buffer.from(presentedToken, 'utf8');

    for (const [uid, expected] of this.tokenByUid.entries()) {
      const expectedBuf = Buffer.from(expected, 'utf8');
      if (presentedBuf.length === expectedBuf.length && crypto.timingSafeEqual(presentedBuf, expectedBuf)) {
        return uid;
      }
    }

    return null;
  }
}

export interface IpcBridgeOptions {
  host?: string;
  port: number;
  tokenStore: UidTokenStore;
  onStatus?: (uid: number) => Record<string, unknown>;
}

export interface IpcBridgeServer {
  port: number;
  close(): Promise<void>;
}

export async function createIpcBridge(options: IpcBridgeOptions): Promise<IpcBridgeServer> {
  const host = options.host ?? '127.0.0.1';
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
    throw new Error(`IPC bridge must bind to loopback only, got: ${host}`);
  }

  const server = http.createServer((req, res) => {
    const authHeader = req.headers.authorization ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const uid = match ? options.tokenStore.verifyToken(match[1]!.trim()) : null;

    if (uid === null) {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'UNAUTHORIZED' }));
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, uid }));
      return;
    }

    if (req.method === 'GET' && req.url === '/status') {
      const payload = options.onStatus ? options.onStatus(uid) : { uid, enforced: true };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(payload));
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'NOT_FOUND' }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  const boundPort = typeof addr === 'object' && addr ? addr.port : options.port;

  return {
    port: boundPort,
    close(): Promise<void> {
      return new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
