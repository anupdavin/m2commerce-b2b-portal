/**
 * M2Commerce SupplyOS - Authentication & Role-Based Access Control (RBAC)
 * Google Sign-In via signInWithPopup; authoritative role & status live in Firestore /users/{uid}.
 */

import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebaseSync, handleFirestoreError, OperationType } from './firebase.js';

export const BOOTSTRAP_ADMIN_EMAIL = 'davinanup@gmail.com';

export const ROLES = ['buyer_admin', 'buyer_analyst', 'supplier', 'pending'];

export const ROLE_LABELS = {
  buyer_admin: 'Buyer Admin',
  buyer_analyst: 'Buyer Analyst',
  supplier: 'Supplier',
  pending: 'Pending Approval',
};

export const STATUS_LABELS = {
  active: 'Active',
  pending: 'Pending',
  revoked: 'Revoked',
};

export const ROLE_MATRIX = [
  { capability: 'Control Tower, FX, Customs & Margin Visibility', buyer_admin: 'Full', buyer_analyst: 'Read', supplier: 'Blocked', pending: 'Blocked' },
  { capability: 'Edit Global FX, Spread & Stress Shocks', buyer_admin: 'Full', buyer_analyst: 'Blocked', supplier: 'Blocked', pending: 'Blocked' },
  { capability: 'Manage Suppliers, SKUs & RFQs', buyer_admin: 'Full', buyer_analyst: 'Edit', supplier: 'Own Docs / Assigned RFQs', pending: 'Blocked' },
  { capability: 'Submit / Revise Quotes', buyer_admin: 'Full + Award', buyer_analyst: 'Non-Awarded', supplier: 'Own Only (No Freight)', pending: 'Blocked' },
  { capability: 'Purchase Orders (Draft -> Compliance Gate)', buyer_admin: 'Full', buyer_analyst: 'Edit', supplier: 'Read Own', pending: 'Blocked' },
  { capability: 'Lock / Approve POs (Deposit & Production)', buyer_admin: 'Full', buyer_analyst: 'Blocked', supplier: 'Blocked', pending: 'Blocked' },
  { capability: 'Audit Ledger (Append-Only)', buyer_admin: 'Read + Append', buyer_analyst: 'Read + Append', supplier: 'Append Own', pending: 'Blocked' },
  { capability: 'User Access & Role Management', buyer_admin: 'Full', buyer_analyst: 'Blocked', supplier: 'Blocked', pending: 'Blocked' },
];

export function isActiveAdmin(profile) {
  return Boolean(profile && profile.role === 'buyer_admin' && profile.status === 'active');
}

export function isActiveAnalyst(profile) {
  return Boolean(profile && profile.role === 'buyer_analyst' && profile.status === 'active');
}

export function isBuyerRole(profile) {
  return isActiveAdmin(profile) || isActiveAnalyst(profile);
}

export function isSupplierRole(profile) {
  return Boolean(
    profile &&
    profile.role === 'supplier' &&
    profile.status === 'active' &&
    profile.supplierId
  );
}

export function canManageUsers(profile) {
  return isActiveAdmin(profile);
}

export function canEditSettings(profile) {
  return isActiveAdmin(profile);
}

export function canAwardQuote(profile) {
  return isActiveAdmin(profile);
}

export function canPromotePo(profile) {
  return isActiveAdmin(profile);
}

export function watchAuthState(callback) {
  const { auth } = getFirebaseSync();
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  const { auth, googleProvider } = getFirebaseSync();
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  const { auth } = getFirebaseSync();
  return signOut(auth);
}

function cleanDisplayName(fbUser) {
  const raw = String(fbUser.displayName || fbUser.email?.split('@')[0] || 'User').trim();
  return raw.slice(0, 120) || 'User';
}

function isVerifiedBootstrapAdmin(fbUser) {
  return Boolean(
    fbUser.emailVerified &&
    String(fbUser.email || '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL
  );
}

export async function ensureUserProfile(fbUser) {
  const { db } = getFirebaseSync();
  const uid = fbUser.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/profile`;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'profile');

  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  let profileData;
  if (!snap.exists()) {
    const isAdminUser = isVerifiedBootstrapAdmin(fbUser);
    const payload = {
      uid,
      displayName: cleanDisplayName(fbUser),
      role: isAdminUser ? 'buyer_admin' : 'pending',
      status: isAdminUser ? 'active' : 'pending',
      supplierId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
    profileData = {
      uid,
      displayName: payload.displayName,
      role: payload.role,
      status: payload.status,
      supplierId: payload.supplierId,
    };
  } else {
    profileData = snap.data();
  }

  // Ensure isolated PII doc exists and stays current
  let privData = { email: String(fbUser.email || '').slice(0, 200), photoUrl: String(fbUser.photoURL || '').slice(0, 600) };
  try {
    const privSnap = await getDoc(privateRef);
    const existingPriv = privSnap.exists() ? privSnap.data() : null;
    if (!existingPriv || existingPriv.email !== privData.email || existingPriv.photoUrl !== privData.photoUrl) {
      await setDoc(privateRef, {
        email: privData.email,
        photoUrl: privData.photoUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      privData = { email: existingPriv.email, photoUrl: existingPriv.photoUrl };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }

  return {
    uid: profileData.uid,
    displayName: profileData.displayName,
    role: profileData.role,
    status: profileData.status,
    supplierId: profileData.supplierId || '',
    email: privData.email,
    photoUrl: privData.photoUrl,
    emailVerified: Boolean(fbUser.emailVerified),
  };
}

export function subscribeUserProfile(uid, onUpdate, onError) {
  const { db } = getFirebaseSync();
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data());
      }
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function listAllUsers() {
  const { db } = getFirebaseSync();
  const usersPath = 'users';
  let snap;
  try {
    snap = await getDocs(query(collection(db, usersPath), limit(100)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, usersPath);
  }

  const users = [];
  for (const d of snap.docs) {
    const data = d.data();
    let email = '';
    let photoUrl = '';
    try {
      const privSnap = await getDoc(doc(db, 'users', d.id, 'private', 'profile'));
      if (privSnap.exists()) {
        email = privSnap.data().email || '';
        photoUrl = privSnap.data().photoUrl || '';
      }
    } catch {
      // Keep non-fatal if an older record lacks private doc
    }
    users.push({
      uid: data.uid || d.id,
      displayName: data.displayName || 'User',
      role: data.role || 'pending',
      status: data.status || 'pending',
      supplierId: data.supplierId || '',
      email,
      photoUrl,
    });
  }

  // Sort admins first, then analysts, suppliers, pending
  const order = { buyer_admin: 0, buyer_analyst: 1, supplier: 2, pending: 3 };
  users.sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9) || a.displayName.localeCompare(b.displayName));
  return users;
}

export async function updateUserRole(targetUid, { role, status, supplierId, displayName }) {
  const { db } = getFirebaseSync();
  const path = `users/${targetUid}`;
  const cleanRole = ROLES.includes(role) ? role : 'pending';
  const cleanStatus = ['pending', 'active', 'revoked'].includes(status) ? status : 'pending';
  const cleanSupplierId = cleanRole === 'supplier' ? String(supplierId || '').trim().slice(0, 64) : '';
  if (cleanRole === 'supplier' && cleanStatus === 'active' && !cleanSupplierId) {
    throw new Error('Select a Supplier ID before activating a Supplier account.');
  }

  const patch = {
    role: cleanRole,
    status: cleanStatus,
    supplierId: cleanSupplierId,
    updatedAt: serverTimestamp(),
  };
  if (typeof displayName === 'string' && displayName.trim()) {
    patch.displayName = displayName.trim().slice(0, 120);
  }

  try {
    await updateDoc(doc(db, 'users', targetUid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
