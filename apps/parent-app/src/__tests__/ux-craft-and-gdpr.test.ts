import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { formatRelativeTime, buildConsentLogEntry } from '../lib/motion';

const appPath = path.resolve(__dirname, '../app.ts');
const themePath = path.resolve(__dirname, '../styles/theme.css');
const privacyPath = path.resolve(__dirname, '../../public/privacy.html');

describe('UX Craft, Forms, Resilience & EDPB GDPR (v1.0.9)', () => {
  it('formats human relative timestamps in SK and EN', () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeTime(now - 15_000, 'sk', now)).toBe('Práve teraz');
    expect(formatRelativeTime(now - 15_000, 'en', now)).toBe('Just now');
    expect(formatRelativeTime(now - 5 * 60_000, 'sk', now)).toBe('Pred 5 min');
    expect(formatRelativeTime(now - 3 * 3600_000, 'sk', now)).toBe('Pred 3 h');
    expect(formatRelativeTime(now - 26 * 3600_000, 'sk', now)).toBe('Včera');
    expect(formatRelativeTime(now - 26 * 3600_000, 'en', now)).toBe('Yesterday');
  });

  it('builds structured timestamped consent log entries', () => {
    const ess = buildConsentLogEntry('essential', '1.0.9', '2026-12-29T19:00:00.000Z');
    expect(ess).toEqual({
      decision: 'essential',
      timestampIso: '2026-12-29T19:00:00.000Z',
      policyVersion: '1.0.9',
      categories: { essential: true, analytics: false },
    });

    const acc = buildConsentLogEntry('accepted', '1.0.9', '2026-12-29T19:00:00.000Z');
    expect(acc.categories).toEqual({ essential: true, analytics: true });
  });

  it('enforces scroll-margin-top, aspect-ratio, equal-prominence cookie buttons, and GDPR disclosures', () => {
    const css = fs.readFileSync(themePath, 'utf8');
    expect(css).toContain('scroll-margin-top: 84px;');
    expect(css).toContain('aspect-ratio: 4 / 3;');
    expect(css).toContain('aspect-ratio: 1 / 1;');
    expect(css).toContain('.error-retry-banner');
    expect(css).toContain('.cookie-actions');

    const appSrc = fs.readFileSync(appPath, 'utf8');
    expect(appSrc).toContain('formatRelativeTime');
    expect(appSrc).toContain('saveConsentLog');
    expect(appSrc).toContain('reset-consent');
    expect(appSrc).toContain('mouseenter');
    expect(appSrc).toContain('Escape');
    // Both cookie buttons must share btn-secondary (no dark-pattern btn-primary bias)
    expect(appSrc).toContain('class="btn btn-secondary" data-action="consent-essential"');
    expect(appSrc).toContain('class="btn btn-secondary" data-action="consent-accept"');
    const styleCount = (appSrc.match(/style="/g) ?? []).length;
    expect(styleCount).toBeLessThanOrEqual(15);

    const privacy = fs.readFileSync(privacyPath, 'utf8');
    expect(privacy).toContain('eur3');
    expect(privacy).toContain('12 months');
    expect(privacy).toContain('SCC');
    expect(privacy).toContain('Art. 8');
    expect(privacy).toContain('72 hours');
    expect(privacy).toContain('support@aegisquest.app');
  });
});
