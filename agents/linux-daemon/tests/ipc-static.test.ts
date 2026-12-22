import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createIpcBridge, UidTokenStore } from '../src/index.js';

function httpGet(
  port: number,
  urlPath: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, method: 'GET', headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('createIpcBridge static /app/ Child Launcher serving', () => {
  it('serves /app/index.html with injected bridge token, assets with MIME types, and blocks traversal', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aq-launcher-'));
    const assetsDir = path.join(tmp, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(
      path.join(tmp, 'index.html'),
      '<!doctype html><html><head><title>Child Launcher</title></head><body>OK</body></html>',
    );
    fs.writeFileSync(path.join(assetsDir, 'app.js'), 'console.log("hi");');
    const secretFile = path.join(path.dirname(tmp), 'aq-secret-should-not-leak.txt');
    fs.writeFileSync(secretFile, 'TOP_SECRET');

    const tokenStore = new UidTokenStore();
    const token = tokenStore.issueToken(2002);
    const bridge = await createIpcBridge({
      host: '127.0.0.1',
      port: 0,
      tokenStore,
      launcherDistDir: tmp,
      bridgeToken: token,
    });

    try {
      const redirect = await httpGet(bridge.port, '/app');
      expect(redirect.status).toBe(302);
      expect(redirect.headers.location).toBe('/app/');

      const index = await httpGet(bridge.port, '/app/index.html');
      expect(index.status).toBe(200);
      expect(index.headers['content-type']).toContain('text/html');
      expect(index.body).toContain(`window.__AEGIS_BRIDGE_TOKEN__=${JSON.stringify(token)};`);

      const indexRoot = await httpGet(bridge.port, '/app/');
      expect(indexRoot.status).toBe(200);
      expect(indexRoot.body).toContain('Child Launcher');

      const js = await httpGet(bridge.port, '/app/assets/app.js');
      expect(js.status).toBe(200);
      expect(js.headers['content-type']).toContain('javascript');
      expect(js.body).toBe('console.log("hi");');

      const traversal1 = await httpGet(bridge.port, '/app/../aq-secret-should-not-leak.txt');
      expect(traversal1.status).toBe(403);

      const traversal2 = await httpGet(bridge.port, '/app/%2e%2e/aq-secret-should-not-leak.txt');
      expect(traversal2.status).toBe(403);

      // Authenticated endpoints remain strictly protected
      const statusUnauth = await httpGet(bridge.port, '/status');
      expect(statusUnauth.status).toBe(401);
    } finally {
      await bridge.close();
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.rmSync(secretFile, { force: true });
    }
  });
});

describe('All-in-One install-linux-agent.sh', () => {
  it('supports --mode standard|fortress, --child-uid, launcher desktop entry, and wrapper', () => {
    const pkgRoot = path.resolve(__dirname, '..');
    const script = fs.readFileSync(path.join(pkgRoot, 'scripts', 'install-linux-agent.sh'), 'utf8');
    expect(script).toContain('--mode');
    expect(script).toContain('--child-uid');
    expect(script).toContain('aegisquest-launcher.desktop');
    expect(script).toContain('/usr/local/bin/aegisquest-launcher');
    expect(script).toContain('http://127.0.0.1:${IPC_PORT}/app/');
    expect(script).toContain('Fortress Mode');
  });
});
