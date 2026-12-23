/**
 * M2Commerce SupplyOS - Firebase Web Modular SDK Initialization & Error Handling
 */

import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

let cached = null;

export async function initFirebase() {
  if (cached) return cached;
  const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load Firebase configuration.');
  }
  const firebaseConfig = await res.json();
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  // CRITICAL: Always pass firebaseConfig.firestoreDatabaseId (never rely on '(default)')
  const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  const auth = getAuth(app);
  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  cached = { app, auth, db, googleProvider, firebaseConfig };
  if (typeof window !== 'undefined') {
    testConnection(db);
  }
  return cached;
}

export function getFirebaseSync() {
  if (!cached) {
    throw new Error('Firebase has not been initialized yet.');
  }
  return cached;
}

async function testConnection(db) {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function handleFirestoreError(error, operationType, path) {
  const currentUser = cached?.auth?.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo: (currentUser?.providerData || []).map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })),
    },
    operationType,
    path: path ?? null,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
