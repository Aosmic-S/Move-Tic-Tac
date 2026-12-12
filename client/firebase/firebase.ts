import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  hydrateProfileFromCloud,
  sanitizeProfileForCloud,
} from '../utils/profileSync';
import type { PlayerProfile } from '../utils/storage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const FIREBASE_AUTH_DOMAIN = firebaseConfig.authDomain || '';
export const GOOGLE_OAUTH_CLIENT_ID = firebaseConfig.oAuthClientId || '';

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const REDIRECT_PENDING_KEY = 'move_tic_tac_google_redirect_pending_v1';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isStandalonePWA(): boolean {
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true
    );
  } catch {
    return false;
  }
}

export function subscribeToAuth(
  cb: (user: User | null) => void,
): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signInWithGoogleIdToken(idToken: string): Promise<User> {
  const cred = GoogleAuthProvider.credential(idToken);
  const res = await signInWithCredential(auth, cred);
  return res.user;
}

export async function signInWithGoogleRedirect(): Promise<void> {
  try {
    window.sessionStorage.setItem(REDIRECT_PENDING_KEY, String(Date.now()));
  } catch {
    // Ignore storage error
  }
  await signInWithRedirect(auth, googleProvider);
}

export async function consumeGoogleRedirectResult(): Promise<{
  user: User | null;
  hadPendingRedirect: boolean;
}> {
  let hadPendingRedirect = false;
  try {
    const raw = window.sessionStorage.getItem(REDIRECT_PENDING_KEY);
    if (raw) {
      hadPendingRedirect = true;
      window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
    }
  } catch {
    hadPendingRedirect = false;
  }

  const result = await getRedirectResult(auth);
  return {
    user: result?.user ?? null,
    hadPendingRedirect,
  };
}

export interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    use_fedcm_for_prompt?: boolean;
    use_fedcm_for_button?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
      logo_alignment?: 'left' | 'center';
    },
  ) => void;
  prompt: (momentListener?: (notification: {
    isNotDisplayed?: () => boolean;
    isSkippedMoment?: () => boolean;
    isDismissedMoment?: () => boolean;
  }) => void) => void;
}

let gisPromise: Promise<GoogleAccountsIdApi | null> | null = null;

export function loadGoogleIdentityServices(): Promise<GoogleAccountsIdApi | null> {
  if (typeof window === 'undefined' || !GOOGLE_OAUTH_CLIENT_ID) {
    return Promise.resolve(null);
  }
  const existing = (window as unknown as {
    google?: { accounts?: { id?: GoogleAccountsIdApi } };
  }).google?.accounts?.id;
  if (existing) {
    return Promise.resolve(existing);
  }
  if (gisPromise) return gisPromise;

  gisPromise = new Promise((resolve) => {
    const scriptId = 'google-gsi-client-script';
    const current = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (current) {
      current.addEventListener('load', () => {
        const api = (window as unknown as {
          google?: { accounts?: { id?: GoogleAccountsIdApi } };
        }).google?.accounts?.id;
        resolve(api ?? null);
      });
      current.addEventListener('error', () => resolve(null));
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const api = (window as unknown as {
        google?: { accounts?: { id?: GoogleAccountsIdApi } };
      }).google?.accounts?.id;
      resolve(api ?? null);
    };
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });

  return gisPromise;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function loadCloudProfile(
  uid: string,
  fallback: PlayerProfile,
): Promise<PlayerProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return hydrateProfileFromCloud(snap.data() as Record<string, unknown>, fallback);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudProfile(
  uid: string,
  profile: PlayerProfile,
): Promise<void> {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  const payload = sanitizeProfileForCloud(uid, profile);

  try {
    const existing = await getDoc(docRef);
    if (!existing.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        playerName: payload.playerName,
        avatarId: payload.avatarId,
        wins: payload.wins,
        matchesPlayed: payload.matchesPlayed,
        theme: payload.theme,
        soundMuted: payload.soundMuted,
        reducedMotion: payload.reducedMotion,
        highContrast: payload.highContrast,
        rulesConfig: payload.rulesConfig,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const op = OperationType.WRITE;
    handleFirestoreError(error, op, path);
  }
}
