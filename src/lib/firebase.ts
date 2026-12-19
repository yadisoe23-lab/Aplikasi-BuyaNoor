import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface ResolvedAuthInfo {
  email: string;
  isGoogleProvider: boolean;
  isVerified: boolean;
}

/**
 * Mengambil email terverifikasi baik dari top-level user.email maupun fallback
 * providerData / ID token claims (untuk proyek Firebase Identity Platform dengan
 * mode "multiple accounts per email" di mana user.email kadang kosong).
 */
export async function getResolvedAuthInfo(u: User | null): Promise<ResolvedAuthInfo> {
  if (!u) {
    return { email: '', isGoogleProvider: false, isVerified: false };
  }

  let claimsEmail = '';
  let claimsEmailVerified = false;
  let claimsProvider = '';

  try {
    const tokenRes = await u.getIdTokenResult();
    const claims = tokenRes.claims as Record<string, unknown>;
    if (typeof claims.email === 'string' && claims.email.trim()) {
      claimsEmail = claims.email.trim();
    }
    if (claims.email_verified === true) {
      claimsEmailVerified = true;
    }
    const fb = claims.firebase as { sign_in_provider?: unknown; identities?: { email?: unknown } } | undefined;
    if (fb && typeof fb.sign_in_provider === 'string') {
      claimsProvider = fb.sign_in_provider;
    }
    if (!claimsEmail && fb?.identities && Array.isArray(fb.identities.email) && typeof fb.identities.email[0] === 'string') {
      claimsEmail = fb.identities.email[0].trim();
    }
  } catch {
    // Abaikan kegagalan membaca token claims, gunakan field user/providerData
  }

  const googleProviderInfo = u.providerData?.find((p) => p.providerId === 'google.com');
  const anyProviderWithEmail = u.providerData?.find((p) => Boolean(p.email));
  const resolvedEmail = (
    u.email?.trim() ||
    googleProviderInfo?.email?.trim() ||
    anyProviderWithEmail?.email?.trim() ||
    claimsEmail
  ).toLowerCase();

  const isGoogleProvider = Boolean(googleProviderInfo) || claimsProvider === 'google.com';
  const isVerified = u.emailVerified === true || claimsEmailVerified || (isGoogleProvider && Boolean(resolvedEmail));

  return {
    email: resolvedEmail,
    isGoogleProvider,
    isVerified,
  };
}

export const OWNER_EMAIL = 'yadisoe23@gmail.com';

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
  path: string | null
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore offline: periksa konfigurasi Firebase Anda.');
    }
  }
}
