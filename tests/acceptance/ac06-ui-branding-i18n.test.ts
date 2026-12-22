import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

function collectFiles(dir: string, exts = ['.ts', '.tsx', '.js', '.jsx']): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

describe('AC-06: Expo Web Builds, Child Role Isolation, SK/EN Parity & Nordic Carbon & Gold Palette', () => {
  it('builds both Expo Web apps into dist/ with index.html', () => {
    expect(fs.existsSync(path.join(ROOT, 'apps/parent-app/dist/index.html'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'apps/child-launcher/dist/index.html'))).toBe(true);
  });

  it('keeps apps/child-launcher strictly isolated from parent admin routes', () => {
    const files = collectFiles(path.join(ROOT, 'apps/child-launcher/src'));
    expect(files.length).toBeGreaterThan(0);
    const forbidden = ['/api/gdpr/erase', '/break-glass/sign', '/api/families/co-parent'];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const f of forbidden) {
        expect(content, `Forbidden parent endpoint ${f} found in ${file}`).not.toContain(f);
      }
    }
  });

  it('has 100% SK <-> EN i18n key parity', () => {
    const sk = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/shared-core/src/i18n/sk.json'), 'utf8'));
    const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/shared-core/src/i18n/en.json'), 'utf8'));
    expect(flattenKeys(sk)).toEqual(flattenKeys(en));
  });

  it('uses Nordic Carbon & Gold tokens with zero dark navy (#0F172A / #1E1B4B)', () => {
    const tokensSrc = fs.readFileSync(path.join(ROOT, 'packages/shared-core/src/brand/tokens.ts'), 'utf8');
    expect(tokensSrc).toContain('#F9F9F8');
    expect(tokensSrc).toContain('#18181B');
    expect(tokensSrc).toContain('#141413');
    expect(tokensSrc).toContain('#EAB308');
    expect(tokensSrc).toContain('#15803D');

    const files = [
      path.join(ROOT, 'packages/shared-core/src/brand/tokens.ts'),
      ...collectFiles(path.join(ROOT, 'apps/parent-app/src')),
      ...collectFiles(path.join(ROOT, 'apps/child-launcher/src')),
    ];
    for (const f of files) {
      const content = fs.readFileSync(f, 'utf8').toUpperCase();
      expect(content, `Dark navy #0F172A forbidden in ${f}`).not.toContain('#0F172A');
      expect(content, `Dark navy #1E1B4B forbidden in ${f}`).not.toContain('#1E1B4B');
    }
  });
});
