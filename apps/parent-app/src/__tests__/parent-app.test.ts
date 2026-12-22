import { describe, it, expect } from 'vitest';
import { createInitialState } from '../data/mock-state';
import {
  poolPercent,
  totalOverdraftMinutes,
  formatOverdraftAlert,
  reviewQuestProof,
  testDomainPolicy,
  buildGdprExportPayload,
  buildBreakGlassSignature,
} from '../lib/guard-logic';
import { t } from '../lib/i18n';

describe('@aegisquest/parent-app (AegisQuest Guard)', () => {
  it('computes pool percentage and offline overdraft alert in SK and EN', () => {
    const state = createInitialState();
    expect(poolPercent({ usedMinutes: 45, limitMinutes: 90 })).toBe(50);
    expect(poolPercent({ usedMinutes: 120, limitMinutes: 90 })).toBe(100);
    expect(totalOverdraftMinutes(state.children)).toBe(12);
    expect(formatOverdraftAlert('sk', 12)).toContain('12 min');
    expect(formatOverdraftAlert('en', 12)).toContain('12 min');
    expect(t('sk', 'parent.title')).toBe('AegisQuest Guard');
    expect(t('en', 'parent.title')).toBe('AegisQuest Guard');
  });

  it('approves and denies quest proofs with parent comments', () => {
    const state = createInitialState();
    const approved = reviewQuestProof(state.questProofs, 'qp-1', 'approved', 'Great job!');
    expect(approved[0].status).toBe('approved');
    expect(approved[0].parentComment).toBe('Great job!');
    expect(approved[1].status).toBe('pending');
  });

  it('enforces Service Signatures and Allowlist mode via shared-core evaluator', () => {
    const state = createInitialState();
    expect(testDomainPolicy('www.tiktok.com', state.networkPolicy)).toEqual({
      blocked: true,
      reason: 'SERVICE_BLOCKED',
      matchedService: 'tiktok',
    });
    expect(testDomainPolicy('khanacademy.org', state.networkPolicy).blocked).toBe(false);
    expect(
      testDomainPolicy('random-site.org', {
        ...state.networkPolicy,
        browserMode: 'ALLOWLIST_ONLY',
      }).blocked,
    ).toBe(true);
  });

  it('builds GDPR export payload and ES256 break-glass signature stub', () => {
    const state = createInitialState();
    const exported = JSON.parse(buildGdprExportPayload(state));
    expect(exported.schema).toBe('aegisquest.gdpr-export.v1');
    expect(exported.children.length).toBe(2);

    const signed = buildBreakGlassSignature('dev-mia-android');
    expect(signed.endpoint).toBe('/break-glass/sign');
    expect(signed.token).toContain('AQ-BG-ES256.dev-mia-android.');
  });
});
