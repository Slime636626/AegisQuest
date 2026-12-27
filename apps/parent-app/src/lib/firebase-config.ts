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

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';

export interface FirebaseAuthResult {
  ok: boolean;
  idToken?: string;
  localId?: string;
  email?: string;
  displayName?: string;
  redirecting?: boolean;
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

function getOrInitFirebaseApp(config: FirebaseWebConfig): FirebaseApp {
  const existing = getApps().find((a) => a.name === '[DEFAULT]');
  if (existing) return existing;
  return initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket || undefined,
    messagingSenderId: config.messagingSenderId || undefined,
    appId: config.appId || undefined,
  });
}

export async function signInWithGooglePopup(
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<FirebaseAuthResult> {
  if (!config.apiKey || !config.projectId) {
    return { ok: false, error: 'FIREBASE_NOT_CONFIGURED' };
  }

  try {
    const app = getOrInitFirebaseApp(config);
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const cred = await signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken();
      return {
        ok: true,
        idToken,
        localId: cred.user.uid,
        email: cred.user.email ?? undefined,
        displayName: cred.user.displayName ?? undefined,
      };
    } catch (popupErr) {
      const code =
        popupErr && typeof popupErr === 'object' && 'code' in popupErr
          ? String((popupErr as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, provider);
        return { ok: false, redirecting: true, error: 'POPUP_BLOCKED_REDIRECTING' };
      }
      throw popupErr;
    }
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    return {
      ok: false,
      error: code || (err instanceof Error ? err.message : 'GOOGLE_AUTH_FAILED'),
    };
  }
}

export interface FirestoreFamilyDoc {
  ownerUid: string;
  familyName?: string;
  parentEmail?: string;
  coParentEmails?: string[];
  pairedChildUids?: string[];
  totpSecret?: string;
  stateJson?: string;
  updatedAtMs?: number;
}

export async function loadParentFamilyFromFirestore(
  familyId: string,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<FirestoreFamilyDoc | null> {
  if (!config.apiKey || !config.projectId || !familyId) return null;
  const db = getFirestore(getOrInitFirebaseApp(config));
  const snap = await getDoc(doc(db, 'families', familyId));
  return snap.exists() ? (snap.data() as FirestoreFamilyDoc) : null;
}

export async function saveFamilyToFirestore(
  familyId: string,
  payload: FirestoreFamilyDoc,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<boolean> {
  if (!config.apiKey || !config.projectId || !familyId) return false;
  const db = getFirestore(getOrInitFirebaseApp(config));
  await setDoc(
    doc(db, 'families', familyId),
    { ...payload, updatedAtMs: Date.now() },
    { merge: true },
  );
  return true;
}

export function subscribeFamilyFromFirestore(
  familyId: string,
  onUpdate: (data: FirestoreFamilyDoc) => void,
  config: FirebaseWebConfig = readFirebaseConfig(),
  onError?: (err: Error) => void,
): Unsubscribe | null {
  if (!config.apiKey || !config.projectId || !familyId) return null;
  const db = getFirestore(getOrInitFirebaseApp(config));
  return onSnapshot(
    doc(db, 'families', familyId),
    (snap) => {
      if (snap.exists()) onUpdate(snap.data() as FirestoreFamilyDoc);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function publishPairingCodeToFirestore(
  code: string,
  payload: { ownerUid: string; familyId: string; childId: string; familyName?: string },
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<boolean> {
  if (!config.apiKey || !config.projectId || !code) return false;
  const db = getFirestore(getOrInitFirebaseApp(config));
  await setDoc(doc(db, 'pairingCodes', code.toUpperCase()), {
    ...payload,
    createdAtMs: Date.now(),
  });
  return true;
}

export async function deleteFamilyFromFirestore(
  familyId: string,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<boolean> {
  if (!config.apiKey || !config.projectId || !familyId) return false;
  const db = getFirestore(getOrInitFirebaseApp(config));
  await deleteDoc(doc(db, 'families', familyId));
  return true;
}

export async function signInWithEmailSdk(
  email: string,
  password: string,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<FirebaseAuthResult> {
  if (!config.apiKey || !config.projectId) {
    return { ok: false, error: 'FIREBASE_NOT_CONFIGURED' };
  }
  try {
    const auth = getAuth(getOrInitFirebaseApp(config));
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const idToken = await cred.user.getIdToken();
    return {
      ok: true,
      idToken,
      localId: cred.user.uid,
      email: cred.user.email ?? email,
      displayName: cred.user.displayName ?? undefined,
    };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    return { ok: false, error: code || (err instanceof Error ? err.message : 'AUTH_FAILED') };
  }
}

export async function signUpWithEmailSdk(
  email: string,
  password: string,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<FirebaseAuthResult> {
  if (!config.apiKey || !config.projectId) {
    return { ok: false, error: 'FIREBASE_NOT_CONFIGURED' };
  }
  try {
    const auth = getAuth(getOrInitFirebaseApp(config));
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const idToken = await cred.user.getIdToken();
    return {
      ok: true,
      idToken,
      localId: cred.user.uid,
      email: cred.user.email ?? email,
      displayName: cred.user.displayName ?? undefined,
    };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    return { ok: false, error: code || (err instanceof Error ? err.message : 'SIGNUP_FAILED') };
  }
}

export async function signOutFirebaseSdk(
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<void> {
  if (!config.apiKey || !config.projectId) return;
  try {
    const auth = getAuth(getOrInitFirebaseApp(config));
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}

export function subscribeAuthState(
  onUser: (user: User | null) => void,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Unsubscribe | null {
  if (!config.apiKey || !config.projectId) return null;
  const auth = getAuth(getOrInitFirebaseApp(config));
  return onAuthStateChanged(auth, onUser);
}

export async function findFamilyForParentInFirestore(
  uid: string,
  email: string,
  config: FirebaseWebConfig = readFirebaseConfig(),
): Promise<{ familyId: string; data: FirestoreFamilyDoc } | null> {
  if (!config.apiKey || !config.projectId || !uid) return null;
  const db = getFirestore(getOrInitFirebaseApp(config));
  const ownSnap = await getDoc(doc(db, 'families', uid));
  if (ownSnap.exists()) {
    return { familyId: uid, data: ownSnap.data() as FirestoreFamilyDoc };
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  try {
    const q = query(
      collection(db, 'families'),
      where('coParentEmails', 'array-contains', normalizedEmail),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const first = snap.docs[0];
      return { familyId: first.id, data: first.data() as FirestoreFamilyDoc };
    }
  } catch {
    // Query may fail if index/rules disallow; return null cleanly
  }
  return null;
}
