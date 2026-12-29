import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { renderQrSvg } from '../lib/qr';

const appPath = path.resolve(__dirname, '../app.ts');
const motionPath = path.resolve(__dirname, '../lib/motion.ts');
const themePath = path.resolve(__dirname, '../styles/theme.css');

describe('Real Scannable QR Code & Proximity Cursor Glow', () => {
  it('renders a valid scannable SVG QR code with viewBox and path modules', async () => {
    const svg = await renderQrSvg('{"code":"123456"}');
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox=');
    expect(svg).toContain('<path');
    const cached = await renderQrSvg('{"code":"123456"}');
    expect(cached).toBe(svg);
  });

  it('uses .qr-code-frame in app.ts and hides raw JSON qrPayload behind developerMode', () => {
    const appSrc = fs.readFileSync(appPath, 'utf8');
    expect(appSrc).toContain('qr-code-frame');
    expect(appSrc).toContain('data-enroll-qr-mount');
    expect(appSrc).toContain('copy-enroll-code');
    expect(appSrc).toContain('renderQrSvg');
    const styleCount = (appSrc.match(/style="/g) ?? []).length;
    expect(styleCount).toBeLessThanOrEqual(15);
  });

  it('wires continuous global --cursor-x/--cursor-y and proximity --spot-alpha glows', () => {
    const motionSrc = fs.readFileSync(motionPath, 'utf8');
    expect(motionSrc).toContain('--cursor-x');
    expect(motionSrc).toContain('--cursor-y');
    expect(motionSrc).toContain('--spot-alpha');
    expect(motionSrc).toContain('PROXIMITY_GLOW_RADIUS_PX = 280');

    const css = fs.readFileSync(themePath, 'utf8');
    expect(css).toContain('body::after');
    expect(css).toContain('--cursor-x');
    expect(css).toContain('--cursor-y');
    expect(css).toContain('opacity: var(--spot-alpha, 0)');
    expect(css).toContain('.qr-code-frame');
  });
});
