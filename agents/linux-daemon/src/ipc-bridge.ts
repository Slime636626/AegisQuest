import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function injectBridgeToken(html: string, token: string): string {
  const snippet = `<script>window.__AEGIS_BRIDGE_TOKEN__=${JSON.stringify(token)};</script>`;
  const headCloseIdx = html.toLowerCase().indexOf('</head>');
  if (headCloseIdx !== -1) {
    return `${html.slice(0, headCloseIdx)}${snippet}${html.slice(headCloseIdx)}`;
  }
  return `${snippet}${html}`;
}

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
  /** Optional path to bundled `apps/child-launcher/dist` served at `/app/`. */
  launcherDistDir?: string;
  /** Optional token injected into `/app/index.html` as `window.__AEGIS_BRIDGE_TOKEN__`. */
  bridgeToken?: string;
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

  const resolvedLauncherDir = options.launcherDistDir
    ? path.resolve(options.launcherDistDir)
    : null;

  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? '/';
    const urlPath = rawUrl.split('?')[0] ?? '/';

    // Serve bundled visual Child Launcher UI at /app/ (loopback only).
    if (resolvedLauncherDir && req.method === 'GET' && (urlPath === '/app' || urlPath.startsWith('/app/'))) {
      if (urlPath === '/app') {
        res.writeHead(302, { location: '/app/' });
        res.end();
        return;
      }

      const relRaw = urlPath.slice('/app/'.length);
      let decodedRel: string;
      try {
        decodedRel = decodeURIComponent(relRaw);
      } catch {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'BAD_REQUEST' }));
        return;
      }

      if (decodedRel.includes('\0') || decodedRel.split(/[/\\]+/).includes('..')) {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'FORBIDDEN' }));
        return;
      }

      const safeRel = decodedRel === '' ? 'index.html' : decodedRel;
      const targetPath = path.resolve(resolvedLauncherDir, safeRel);
      const rootWithSep = resolvedLauncherDir.endsWith(path.sep)
        ? resolvedLauncherDir
        : resolvedLauncherDir + path.sep;

      if (targetPath !== resolvedLauncherDir && !targetPath.startsWith(rootWithSep)) {
        res.writeHead(403, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'FORBIDDEN' }));
        return;
      }

      if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'NOT_FOUND' }));
        return;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
      if (ext === '.html' && path.basename(targetPath) === 'index.html' && options.bridgeToken) {
        const html = fs.readFileSync(targetPath, 'utf8');
        const injected = injectBridgeToken(html, options.bridgeToken);
        res.writeHead(200, { 'content-type': contentType, 'cache-control': 'no-store' });
        res.end(injected);
        return;
      }

      const content = fs.readFileSync(targetPath);
      res.writeHead(200, { 'content-type': contentType });
      res.end(content);
      return;
    }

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
