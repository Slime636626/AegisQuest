import crypto from 'node:crypto';

export interface Es256KeyPair {
  publicKeyPem: string;
  privateKeyPem: string;
}

/**
 * Deterministic canonical JSON serialization with recursively sorted object keys.
 */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJson(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const entries = sortedKeys
    .filter((k) => record[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonicalizeJson(record[k])}`);
  return `{${entries.join(',')}}`;
}

/**
 * Generates an ES256 (NIST P-256 / prime256v1) key pair in PEM format.
 */
export function generateEs256KeyPair(): Es256KeyPair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

/**
 * Signs canonicalized JSON payload with ES256 (SHA-256 + ECDSA P-256) and returns base64url signature.
 */
export function signCanonicalJson(payload: unknown, privateKeyPem: string): string {
  const data = Buffer.from(canonicalizeJson(payload), 'utf8');
  return crypto.sign('sha256', data, privateKeyPem).toString('base64url');
}

/**
 * Verifies a base64url ES256 signature over canonicalized JSON payload.
 */
export function verifyCanonicalJson(
  payload: unknown,
  signatureB64Url: string,
  publicKeyPem: string,
): boolean {
  try {
    const data = Buffer.from(canonicalizeJson(payload), 'utf8');
    const sig = Buffer.from(signatureB64Url, 'base64url');
    return crypto.verify('sha256', data, publicKeyPem, sig);
  } catch {
    return false;
  }
}

export function buildBreakGlassMessage(deviceId: string, nonce: string): string {
  return `${deviceId}||${nonce}||UNENROLL`;
}

/**
 * Signs the break-glass unenroll challenge string: deviceId || nonce || UNENROLL.
 */
export function signBreakGlassChallenge(
  deviceId: string,
  nonce: string,
  privateKeyPem: string,
): string {
  const data = Buffer.from(buildBreakGlassMessage(deviceId, nonce), 'utf8');
  return crypto.sign('sha256', data, privateKeyPem).toString('base64url');
}

/**
 * Verifies a break-glass challenge-response signature over deviceId || nonce || UNENROLL.
 */
export function verifyBreakGlassSignature(
  deviceId: string,
  nonce: string,
  signatureB64Url: string,
  publicKeyPem: string,
): boolean {
  try {
    const data = Buffer.from(buildBreakGlassMessage(deviceId, nonce), 'utf8');
    const sig = Buffer.from(signatureB64Url, 'base64url');
    return crypto.verify('sha256', data, publicKeyPem, sig);
  } catch {
    return false;
  }
}
