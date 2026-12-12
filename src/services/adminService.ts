import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, db, handleFirestoreError } from '../firebase';

export const SUPER_ADMIN_EMAIL = 'nday7887@gmail.com';
const ADMINS_COLLECTION = 'admins';
const ADMIN_REQUESTS_COLLECTION = 'adminRequests';

export type AdminRole = 'super_admin' | 'admin';
export type AdminAccountStatus = 'active' | 'revoked';
export type AdminRequestStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface AdminProfile {
  uid: string;
  email: string;
  displayName: string;
  schoolName: string;
  workspaceName: string;
  role: AdminRole;
  status: AdminAccountStatus;
  approvedBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminRequest {
  uid: string;
  email: string;
  displayName: string;
  schoolName: string;
  phone: string;
  note: string;
  status: AdminRequestStatus;
  reviewedBy: string;
  reviewNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAccessState {
  isSuperAdmin: boolean;
  isApprovedAdmin: boolean;
  profile: AdminProfile | null;
  request: AdminRequest | null;
}

function cleanStr(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function toMs(ts: unknown): number {
  return ts instanceof Timestamp ? ts.toMillis() : Date.now();
}

export function isBootstrappedSuperAdmin(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

function mapAdminProfile(id: string, data: Record<string, unknown>): AdminProfile {
  return {
    uid: cleanStr(data.uid || id, 128),
    email: cleanStr(data.email, 200),
    displayName: cleanStr(data.displayName, 120) || 'Admin',
    schoolName: cleanStr(data.schoolName, 200),
    workspaceName: cleanStr(data.workspaceName, 120),
    role: data.role === 'super_admin' ? 'super_admin' : 'admin',
    status: data.status === 'revoked' ? 'revoked' : 'active',
    approvedBy: cleanStr(data.approvedBy, 128),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

function mapAdminRequest(id: string, data: Record<string, unknown>): AdminRequest {
  const statusRaw = String(data.status ?? 'pending');
  const status: AdminRequestStatus =
    statusRaw === 'approved' || statusRaw === 'rejected' || statusRaw === 'revoked'
      ? statusRaw
      : 'pending';
  return {
    uid: cleanStr(data.uid || id, 128),
    email: cleanStr(data.email, 200),
    displayName: cleanStr(data.displayName, 120) || 'Teacher',
    schoolName: cleanStr(data.schoolName, 200),
    phone: cleanStr(data.phone, 60),
    note: cleanStr(data.note, 500),
    status,
    reviewedBy: cleanStr(data.reviewedBy, 128),
    reviewNote: cleanStr(data.reviewNote, 300),
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

export async function ensureSuperAdminProfile(user: User): Promise<AdminProfile | null> {
  if (!isBootstrappedSuperAdmin(user)) return null;
  const docPath = `${ADMINS_COLLECTION}/${user.uid}`;
  const adminRef = doc(db, ADMINS_COLLECTION, user.uid);
  try {
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      return mapAdminProfile(snap.id, snap.data());
    }
    const displayName = cleanStr(user.displayName || user.email?.split('@')[0] || 'Super Admin', 120);
    const email = cleanStr(user.email || SUPER_ADMIN_EMAIL, 200);
    await setDoc(adminRef, {
      uid: user.uid,
      email,
      displayName,
      schoolName: 'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
      workspaceName: 'Super Admin Workspace',
      role: 'super_admin',
      status: 'active',
      approvedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      uid: user.uid,
      email,
      displayName,
      schoolName: 'វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ',
      workspaceName: 'Super Admin Workspace',
      role: 'super_admin',
      status: 'active',
      approvedBy: user.uid,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchMyAdminAccess(user: User | null): Promise<AdminAccessState> {
  if (!user || !user.emailVerified) {
    return {
      isSuperAdmin: false,
      isApprovedAdmin: false,
      profile: null,
      request: null,
    };
  }

  const superAdmin = isBootstrappedSuperAdmin(user);
  if (superAdmin) {
    const profile = await ensureSuperAdminProfile(user);
    return {
      isSuperAdmin: true,
      isApprovedAdmin: true,
      profile,
      request: null,
    };
  }

  const adminPath = `${ADMINS_COLLECTION}/${user.uid}`;
  const reqPath = `${ADMIN_REQUESTS_COLLECTION}/${user.uid}`;

  let profile: AdminProfile | null = null;
  let request: AdminRequest | null = null;

  try {
    const adminSnap = await getDoc(doc(db, ADMINS_COLLECTION, user.uid));
    if (adminSnap.exists()) {
      profile = mapAdminProfile(adminSnap.id, adminSnap.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, adminPath);
  }

  try {
    const reqSnap = await getDoc(doc(db, ADMIN_REQUESTS_COLLECTION, user.uid));
    if (reqSnap.exists()) {
      request = mapAdminRequest(reqSnap.id, reqSnap.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, reqPath);
  }

  return {
    isSuperAdmin: false,
    isApprovedAdmin: profile?.status === 'active',
    profile,
    request,
  };
}

export async function submitAdminRequest(
  user: User,
  form: {
    displayName: string;
    schoolName: string;
    phone: string;
    note: string;
  }
): Promise<AdminRequest> {
  if (!user.emailVerified || !user.email) {
    throw new Error('UNVERIFIED_EMAIL');
  }
  const displayName = cleanStr(form.displayName, 120);
  const schoolName = cleanStr(form.schoolName, 200);
  const phone = cleanStr(form.phone, 60);
  const note = cleanStr(form.note, 500);

  if (!displayName || !schoolName) {
    throw new Error('INVALID_REQUEST_FIELDS');
  }

  const reqPath = `${ADMIN_REQUESTS_COLLECTION}/${user.uid}`;
  const reqRef = doc(db, ADMIN_REQUESTS_COLLECTION, user.uid);

  try {
    const existingSnap = await getDoc(reqRef);
    if (existingSnap.exists()) {
      const existingData = mapAdminRequest(existingSnap.id, existingSnap.data());
      if (existingData.status === 'approved' || existingData.status === 'revoked') {
        throw new Error(`CANNOT_RESUBMIT_${existingData.status.toUpperCase()}`);
      }
      await updateDoc(reqRef, {
        displayName,
        schoolName,
        phone,
        note,
        status: 'pending',
        reviewedBy: '',
        reviewNote: '',
        updatedAt: serverTimestamp(),
      });
      return {
        ...existingData,
        displayName,
        schoolName,
        phone,
        note,
        status: 'pending',
        reviewedBy: '',
        reviewNote: '',
        updatedAtMs: Date.now(),
      };
    }

    const email = cleanStr(user.email, 200);
    await setDoc(reqRef, {
      uid: user.uid,
      email,
      displayName,
      schoolName,
      phone,
      note,
      status: 'pending',
      reviewedBy: '',
      reviewNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      email,
      displayName,
      schoolName,
      phone,
      note,
      status: 'pending',
      reviewedBy: '',
      reviewNote: '',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('CANNOT_RESUBMIT_')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
}

export async function withdrawAdminRequest(uid: string): Promise<void> {
  const reqPath = `${ADMIN_REQUESTS_COLLECTION}/${uid}`;
  try {
    await deleteDoc(doc(db, ADMIN_REQUESTS_COLLECTION, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, reqPath);
  }
}

export async function updateMyAdminWorkspace(
  profile: AdminProfile,
  form: {
    displayName: string;
    schoolName: string;
    workspaceName: string;
  }
): Promise<AdminProfile> {
  const displayName = cleanStr(form.displayName, 120) || profile.displayName;
  const schoolName = cleanStr(form.schoolName, 200);
  const workspaceName = cleanStr(form.workspaceName, 120);
  const docPath = `${ADMINS_COLLECTION}/${profile.uid}`;

  try {
    await updateDoc(doc(db, ADMINS_COLLECTION, profile.uid), {
      displayName,
      schoolName,
      workspaceName,
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      displayName,
      schoolName,
      workspaceName,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function listAdminRequestsForSuperAdmin(): Promise<AdminRequest[]> {
  try {
    const snap = await getDocs(query(collection(db, ADMIN_REQUESTS_COLLECTION), limit(100)));
    const list: AdminRequest[] = [];
    snap.forEach((docSnap) => {
      list.push(mapAdminRequest(docSnap.id, docSnap.data()));
    });
    const orderRank: Record<AdminRequestStatus, number> = {
      pending: 0,
      approved: 1,
      rejected: 2,
      revoked: 3,
    };
    return list.sort((a, b) => {
      const rankDiff = orderRank[a.status] - orderRank[b.status];
      return rankDiff !== 0 ? rankDiff : b.updatedAtMs - a.updatedAtMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ADMIN_REQUESTS_COLLECTION);
  }
}

export async function listAdminsForSuperAdmin(): Promise<AdminProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, ADMINS_COLLECTION), limit(100)));
    const list: AdminProfile[] = [];
    snap.forEach((docSnap) => {
      list.push(mapAdminProfile(docSnap.id, docSnap.data()));
    });
    return list.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'super_admin' ? -1 : 1;
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return b.updatedAtMs - a.updatedAtMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ADMINS_COLLECTION);
  }
}

export async function reviewAdminRequest(
  reviewerUid: string,
  targetRequest: AdminRequest,
  decision: 'approved' | 'rejected' | 'revoked',
  reviewNote: string
): Promise<void> {
  const cleanReviewNote = cleanStr(reviewNote, 300);
  const reqRef = doc(db, ADMIN_REQUESTS_COLLECTION, targetRequest.uid);
  const adminRef = doc(db, ADMINS_COLLECTION, targetRequest.uid);

  try {
    const batch = writeBatch(db);

    if (decision === 'approved' || decision === 'revoked') {
      const nextAdminStatus: AdminAccountStatus = decision === 'approved' ? 'active' : 'revoked';
      const existingAdminSnap = await getDoc(adminRef);
      if (existingAdminSnap.exists()) {
        const existingAdmin = mapAdminProfile(existingAdminSnap.id, existingAdminSnap.data());
        batch.update(adminRef, {
          displayName: cleanStr(targetRequest.displayName, 120) || existingAdmin.displayName,
          schoolName: cleanStr(targetRequest.schoolName, 200),
          workspaceName:
            existingAdmin.workspaceName ||
            cleanStr(targetRequest.schoolName || targetRequest.displayName, 120),
          status: nextAdminStatus,
          approvedBy: reviewerUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(adminRef, {
          uid: targetRequest.uid,
          email: cleanStr(targetRequest.email, 200),
          displayName: cleanStr(targetRequest.displayName, 120) || 'Admin',
          schoolName: cleanStr(targetRequest.schoolName, 200),
          workspaceName: cleanStr(targetRequest.schoolName || targetRequest.displayName, 120),
          role: 'admin',
          status: nextAdminStatus,
          approvedBy: reviewerUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.update(reqRef, {
      status: decision,
      reviewedBy: reviewerUid,
      reviewNote: cleanReviewNote,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${ADMIN_REQUESTS_COLLECTION}/${targetRequest.uid}`);
  }
}

export async function setAdminAccountStatus(
  superAdminUid: string,
  targetAdmin: AdminProfile,
  nextStatus: AdminAccountStatus,
  reviewNote = ''
): Promise<void> {
  const adminRef = doc(db, ADMINS_COLLECTION, targetAdmin.uid);
  const reqRef = doc(db, ADMIN_REQUESTS_COLLECTION, targetAdmin.uid);
  try {
    const batch = writeBatch(db);
    batch.update(adminRef, {
      status: nextStatus,
      approvedBy: superAdminUid,
      updatedAt: serverTimestamp(),
    });

    const reqSnap = await getDoc(reqRef);
    if (reqSnap.exists()) {
      batch.update(reqRef, {
        status: nextStatus === 'active' ? 'approved' : 'revoked',
        reviewedBy: superAdminUid,
        reviewNote: cleanStr(reviewNote, 300),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${ADMINS_COLLECTION}/${targetAdmin.uid}`);
  }
}
