/**
 * Secured hidden Developer Mode gate for AegisQuest Guard (Web).
 *
 * ZERO plaintext passkeys anywhere in code, comments, or tests.
 * Uses salted SHA-256 hash comparison (constant-time) with:
 * - 7-tap / 5s hidden version-footer trigger (or Ctrl+Shift+Alt+D when signed in)
 * - 5 consecutive failed attempts -> 60s brute-force lockout
 * - Optional override via VITE_DEV_MODE_KEY_HASH
 */

export const SALT = 'aegisquest-dev-v1:';
export const DEFAULT_PASSKEY_HASH =
  '6dc3c2208eb15bd473f72163a9828d6eb74209e7e059cccc80a61975b1c28efb';
export const REQUIRED_TAPS = 7;
export const TAP_WINDOW_MS = 5_000;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 60_000;
export const APP_VERSION = '1.0.10';

export type UnlockResult =
  | { status: 'UNLOCKED' }
  | { status: 'INVALID'; attemptsRemaining: number }
  | { status: 'LOCKED_OUT'; remainingSeconds: number };

export function readExpectedDevKeyHash(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = (env?.VITE_DEV_MODE_KEY_HASH ?? '').trim().toLowerCase();
    if (/^[0-9a-f]{64}$/.test(raw)) return raw;
  } catch {
    // Ignore in non-Vite environments
  }
  return DEFAULT_PASSKEY_HASH;
}

export function constantTimeEquals(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) {
    diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  }
  return diff === 0;
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

// Compact pure-TS SHA-256 fallback (FIPS 180-4) for environments without Web Crypto.
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Fallback(data: Uint8Array): string {
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const len = data.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(data);
  buf[len] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => ov.setUint32(idx * 4, val, false));
  return toHex(out);
}

export async function hashPasskey(passkey: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${SALT}${passkey.trim()}`);
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return toHex(new Uint8Array(digest));
  }
  return sha256Fallback(bytes);
}

export class TapUnlockDetector {
  private timestamps: number[] = [];

  constructor(
    private readonly requiredTaps = REQUIRED_TAPS,
    private readonly windowMs = TAP_WINDOW_MS,
  ) {}

  registerTap(nowMs: number = Date.now()): boolean {
    const cutoff = nowMs - this.windowMs;
    this.timestamps = this.timestamps.filter((ts) => ts >= cutoff);
    this.timestamps.push(nowMs);
    if (this.timestamps.length >= this.requiredTaps) {
      this.timestamps = [];
      return true;
    }
    return false;
  }

  reset(): void {
    this.timestamps = [];
  }
}

export class UnlockAttemptGuard {
  private failedAttempts = 0;
  private lockoutUntilMs = 0;

  constructor(
    private readonly maxAttempts = MAX_FAILED_ATTEMPTS,
    private readonly lockoutMs = LOCKOUT_DURATION_MS,
  ) {}

  async verify(
    input: string,
    expectedHash: string = readExpectedDevKeyHash(),
    nowMs: number = Date.now(),
  ): Promise<UnlockResult> {
    if (nowMs < this.lockoutUntilMs) {
      const remainingSeconds = Math.max(1, Math.ceil((this.lockoutUntilMs - nowMs) / 1000));
      return { status: 'LOCKED_OUT', remainingSeconds };
    }

    const candidateHash = await hashPasskey(input);
    if (constantTimeEquals(candidateHash, expectedHash)) {
      this.failedAttempts = 0;
      this.lockoutUntilMs = 0;
      return { status: 'UNLOCKED' };
    }

    this.failedAttempts += 1;
    if (this.failedAttempts >= this.maxAttempts) {
      this.failedAttempts = 0;
      this.lockoutUntilMs = nowMs + this.lockoutMs;
      const remainingSeconds = Math.max(1, Math.ceil(this.lockoutMs / 1000));
      return { status: 'LOCKED_OUT', remainingSeconds };
    }

    return {
      status: 'INVALID',
      attemptsRemaining: this.maxAttempts - this.failedAttempts,
    };
  }
}
