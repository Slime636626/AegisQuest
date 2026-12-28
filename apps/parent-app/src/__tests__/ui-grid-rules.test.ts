import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(__dirname, '../../../..');
const rulesPath = path.join(repoRoot, '.agents/rules/ui-design-system.md');
const appPath = path.join(repoRoot, 'apps/parent-app/src/app.ts');
const themePath = path.join(repoRoot, 'apps/parent-app/src/styles/theme.css');

describe('AegisQuest UI Grid & Design System Rules', () => {
  it('documents the 12-column Bento Grid, 8px scale, card anatomy, and zero inline layout sprawl', () => {
    expect(fs.existsSync(rulesPath)).toBe(true);
    const rules = fs.readFileSync(rulesPath, 'utf8');
    expect(rules).toMatch(/12-column/i);
    expect(rules).toMatch(/8px/i);
    expect(rules).toContain('.bento-grid');
    expect(rules).toContain('.card-head');
    expect(rules).toContain('.card-body');
    expect(rules).toContain('.card-foot');
    expect(rules).toMatch(/inline/i);
  });

  it('removes the blocked-page preview card from app.ts while keeping inline styles <= 15', () => {
    const appSrc = fs.readFileSync(appPath, 'utf8');
    expect(appSrc).not.toContain('blockedPagePreviewTitle');
    expect(appSrc).not.toContain('blockedPageHeading');
    expect(appSrc).not.toContain('blockedPageBody');
    expect(appSrc).not.toContain('blockedPageBackBtn');

    const inlineStyleMatches = appSrc.match(/style="/g) ?? [];
    expect(inlineStyleMatches.length).toBeLessThanOrEqual(15);
  });

  it('defines strict Bento Grid classes and has zero leaked light hexes or dark navy in theme.css', () => {
    const css = fs.readFileSync(themePath, 'utf8');
    for (const cls of [
      '.bento-grid',
      '.span-12',
      '.span-8',
      '.span-6',
      '.span-4',
      '.span-3',
      '.card-head',
      '.card-body',
      '.card-foot',
      '.app-row-grid',
      '.setting-row',
      '.form-grid',
    ]) {
      expect(css).toContain(cls);
    }

    const upper = css.toUpperCase();
    expect(upper).not.toContain(`${'#'}F4F4F0`);
    expect(upper).not.toContain(`${'#'}EAEAE3`);
    expect(upper).not.toContain(`${'#'}FECACA`);
    expect(upper).not.toContain(`${'#'}0F172A`);
    expect(upper).not.toContain(`${'#'}1E1B4B`);
  });
});
