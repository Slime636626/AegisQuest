/**
 * Pure Web Crypto RFC 6238 5-Minute Offline TOTP authenticator.
 * Exact cross-platform match with Android (TotpAuthenticator.kt) and
 * Desktop (TotpAuthenticator.cs): HMAC-SHA1, periodSec=300, digits=6, window=1.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecretBase32(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('CSPRNG unavailable');
  }
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function secondsRemainingInWindow(
  timeMillis: number = Date.now(),
  periodSec = 300,
): number {
  const elapsed = Math.floor(timeMillis / 1000) % periodSec;
  return periodSec - elapsed;
}

export function buildOtpAuthUri(
  secretBase32: string,
  accountLabel: string,
  periodSec = 300,
  digits = 6,
): string {
  const label = encodeURIComponent(`AegisQuest:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secretBase32)}&issuer=AegisQuest&algorithm=SHA1&digits=${digits}&period=${periodSec}`;
}

export async function generateTotpCode(
  secretBase32: string,
  timeMillis: number = Date.now(),
  periodSec = 300,
  digits = 6,
): Promise<string> {
  const keyBytes = decodeBase32(secretBase32);
  if (keyBytes.length === 0) return ''.padStart(digits, '0');
  const counter = Math.floor(timeMillis / 1000 / periodSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await globalThis.crypto.subtle.sign('HMAC', key, counterBuf),
  );
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String(binary % mod).padStart(digits, '0');
}

export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  timeMillis: number = Date.now(),
  periodSec = 300,
  window = 1,
): Promise<boolean> {
  const cleaned = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  for (let delta = -window; delta <= window; delta++) {
    const expected = await generateTotpCode(
      secretBase32,
      timeMillis + delta * periodSec * 1000,
      periodSec,
      6,
    );
    if (expected === cleaned) return true;
  }
  return false;
}
