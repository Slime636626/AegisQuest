import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeDomainInput,
  normalizeEmailInput,
  createUndoEntry,
  isUndoActive,
  UNDO_DURATION_MS,
} from '../lib/motion';

const appPath = path.resolve(__dirname, '../app.ts');
const themePath = path.resolve(__dirname, '../styles/theme.css');

describe('UX Laws & Micro-Interactions (v1.0.8)', () => {
  it('normalizes messy domains and emails per Postel Law', () => {
    expect(normalizeDomainInput('  HTTPS://www.TikTok.com/@user/video?foo=1  ')).toBe('tiktok.com');
    expect(normalizeDomainInput('http://www.poki.com:8080/en/')).toBe('poki.com');
    expect(normalizeDomainInput('  YouTube.COM. ')).toBe('youtube.com');
    expect(normalizeDomainInput('   ')).toBe('');
    expect(normalizeEmailInput('  Parent@Example.COM ')).toBe('parent@example.com');
  });

  it('manages 5-second undo snapshots cleanly', () => {
    const restore = vi.fn();
    const entry = createUndoEntry('routine', 'School', restore, 1_000, UNDO_DURATION_MS);
    expect(isUndoActive(entry, 5_999)).toBe(true);
    expect(isUndoActive(entry, 6_001)).toBe(false);
    entry.restore();
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('includes required motion primitives, reduced-motion guard, and keeps inline style count <= 15', () => {
    const css = fs.readFileSync(themePath, 'utf8');
    expect(css).toContain('.seg-indicator');
    expect(css).toContain('@keyframes aq-shake');
    expect(css).toContain('--spot-x');
    expect(css).toContain('@media (hover: hover) and (pointer: fine)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('toast-undo');

    const appSrc = fs.readFileSync(appPath, 'utf8');
    expect(appSrc).toContain('normalizeDomainInput');
    expect(appSrc).toContain('undo-delete');
    const styleCount = (appSrc.match(/style="/g) ?? []).length;
    expect(styleCount).toBeLessThanOrEqual(15);
  });
});
