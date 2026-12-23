/**
 * Firebase & Google Maps runtime configuration for AegisQuest Guard.
 * All values are read from Vite environment variables (import.meta.env).
 * NEVER hardcode API keys or secrets in source files.
 */

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseAuthResult {
  ok: boolean;
  idToken?: string;
  localId?: string;
  email?: string;
  error?: string;
}

function readEnv(key: string): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (env?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

export function readFirebaseConfig(): FirebaseWebConfig {
  return {
    apiKey: readEnv('VITE_FIREBASE_API_KEY'),
    authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: readEnv('VITE_FIREBASE_APP_ID'),
  };
}

export function isFirebaseConfigured(cfg: FirebaseWebConfig = readFirebaseConfig()): boolean {
  return Boolean(cfg.apiKey && cfg.projectId);
}

export function readGoogleMapsApiKey(): string {
  return readEnv('VITE_GOOGLE_MAPS_API_KEY');
}

export async function firebaseAuthRequest(
  mode: 'signIn' | 'signUp',
  email: string,
  password: string,
  config: FirebaseWebConfig = readFirebaseConfig(),
  fetchImpl: typeof fetch = fetch,
): Promise<FirebaseAuthResult> {
  if (!config.apiKey) {
    return { ok: false, error: 'FIREBASE_NOT_CONFIGURED' };
  }

  const endpoint =
    mode === 'signIn'
      ? `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(config.apiKey)}`
      : `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(config.apiKey)}`;

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const data = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      const errObj = data.error && typeof data.error === 'object' ? (data.error as Record<string, unknown>) : null;
      return { ok: false, error: String(errObj?.message ?? `HTTP_${res.status}`) };
    }
    return {
      ok: true,
      idToken: String(data.idToken ?? ''),
      localId: String(data.localId ?? ''),
      email: String(data.email ?? email),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
  }
}
