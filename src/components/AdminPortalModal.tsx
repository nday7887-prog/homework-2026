import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Crown,
  Database,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminAccessState,
  AdminProfile,
  AdminRequest,
  AdminRequestStatus,
  listAdminRequestsForSuperAdmin,
  listAdminsForSuperAdmin,
  reviewAdminRequest,
  setAdminAccountStatus,
  submitAdminRequest,
  updateMyAdminWorkspace,
  withdrawAdminRequest,
} from '../services/adminService';
import { toKhmerNum } from '../types/worksheet';
import { AuthErrorBanner, type AuthErrorState } from './AuthErrorBanner';

interface AdminPortalModalProps {
  open: boolean;
  user: User | null;
  authReady: boolean;
  signingIn?: boolean;
  authError?: AuthErrorState | null;
  adminAccess: AdminAccessState;
  loadingAccess: boolean;
  ownCloudCount: number;
  ownLocalCount: number;
  defaultSchoolName?: string;
  defaultTeacherName?: string;
  onClose: () => void;
  onSignIn: () => void;
  onSignInRedirect?: () => void;
  onSignOut: () => void;
  onRefreshAccess: () => Promise<void>;
  onAccessUpdated: (next: AdminAccessState) => void;
  onApplyProfileToWorksheet?: (schoolName: string, teacherName: string) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function formatDateKm(ms: number): string {
  try {
    return new Intl.DateTimeFormat('km-KH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function RequestStatusBadge({ status }: { status: AdminRequestStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" /> បានអនុម័ត
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5" /> បានបដិសេធ
      </span>
    );
  }
  if (status === 'revoked') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-300">
        <ShieldOff className="w-3.5 h-3.5" /> បានផ្អាកសិទ្ធិ
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
      <Clock className="w-3.5 h-3.5" /> រង់ចាំអនុម័ត
    </span>
  );
}

export const AdminPortalModal: React.FC<AdminPortalModalProps> = ({
  open,
  user,
  authReady,
  signingIn = false,
  authError = null,
  adminAccess,
  loadingAccess,
  ownCloudCount,
  ownLocalCount,
  defaultSchoolName,
  defaultTeacherName,
  onClose,
  onSignIn,
  onSignInRedirect,
  onSignOut,
  onRefreshAccess,
  onAccessUpdated,
  onApplyProfileToWorksheet,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'account' | 'approvals'>('account');

  // Applicant request form state
  const [reqName, setReqName] = useState('');
  const [reqSchool, setReqSchool] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  // Approved admin workspace profile form state
  const [wsDisplayName, setWsDisplayName] = useState('');
  const [wsSchoolName, setWsSchoolName] = useState('');
  const [wsLabel, setWsLabel] = useState('');
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  // Super Admin management state
  const [directoryView, setDirectoryView] = useState<'requests' | 'admins'>('requests');
  const [statusFilter, setStatusFilter] = useState<'all' | AdminRequestStatus>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [allRequests, setAllRequests] = useState<AdminRequest[]>([]);
  const [allAdmins, setAllAdmins] = useState<AdminProfile[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (adminAccess.isSuperAdmin) {
      setActiveTab('approvals');
    } else {
      setActiveTab('account');
    }
  }, [open, adminAccess.isSuperAdmin]);

  useEffect(() => {
    if (!open || !user) return;
    if (adminAccess.request) {
      setReqName(adminAccess.request.displayName);
      setReqSchool(adminAccess.request.schoolName);
      setReqPhone(adminAccess.request.phone);
      setReqNote(adminAccess.request.note);
    } else {
      setReqName(defaultTeacherName || user.displayName || '');
      setReqSchool(defaultSchoolName || '');
      setReqPhone('');
      setReqNote('');
    }
    if (adminAccess.profile) {
      setWsDisplayName(adminAccess.profile.displayName);
      setWsSchoolName(adminAccess.profile.schoolName);
      setWsLabel(adminAccess.profile.workspaceName);
    }
  }, [open, user, adminAccess, defaultSchoolName, defaultTeacherName]);

  const loadDirectory = async () => {
    if (!adminAccess.isSuperAdmin) return;
    setLoadingDirectory(true);
    try {
      const [reqs, admins] = await Promise.all([
        listAdminRequestsForSuperAdmin(),
        listAdminsForSuperAdmin(),
      ]);
      setAllRequests(reqs);
      setAllAdmins(admins);
    } catch {
      onNotify('មិនអាចទាញយកបញ្ជីសំណើ Admin បានទេ។', 'error');
    } finally {
      setLoadingDirectory(false);
    }
  };

  useEffect(() => {
    if (open && adminAccess.isSuperAdmin) {
      void loadDirectory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, adminAccess.isSuperAdmin]);

  const pendingCount = useMemo(
    () => allRequests.filter((r) => r.status === 'pending').length,
    [allRequests]
  );

  const filteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allRequests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.displayName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.schoolName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q)
      );
    });
  }, [allRequests, statusFilter, searchTerm]);

  const filteredAdmins = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allAdmins;
    return allAdmins.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.schoolName.toLowerCase().includes(q) ||
        a.workspaceName.toLowerCase().includes(q)
    );
  }, [allAdmins, searchTerm]);

  if (!open) return null;

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || submittingReq) return;
    if (!reqName.trim() || !reqSchool.trim()) {
      onNotify('សូមបំពេញឈ្មោះគ្រូ/Admin និងឈ្មោះសាលារៀនជាមុនសិន។', 'info');
      return;
    }
    setSubmittingReq(true);
    try {
      const saved = await submitAdminRequest(user, {
        displayName: reqName,
        schoolName: reqSchool,
        phone: reqPhone,
        note: reqNote,
      });
      onAccessUpdated({
        ...adminAccess,
        request: saved,
      });
      onNotify('បានផ្ញើសំណើសុំគណនី Admin រួចរាល់! សូមរង់ចាំការអនុម័ត។');
    } catch {
      onNotify('មិនអាចផ្ញើសំណើបានទេ សូមពិនិត្យការតភ្ជាប់ហើយសាកល្បងម្តងទៀត។', 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleWithdraw = async () => {
    if (!user || submittingReq) return;
    setSubmittingReq(true);
    try {
      await withdrawAdminRequest(user.uid);
      onAccessUpdated({
        ...adminAccess,
        request: null,
      });
      onNotify('បានដកសំណើចេញរួចរាល់។', 'info');
    } catch {
      onNotify('មិនអាចលុបសំណើបានទេ។', 'error');
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAccess.profile || savingWorkspace) return;
    setSavingWorkspace(true);
    try {
      const updated = await updateMyAdminWorkspace(adminAccess.profile, {
        displayName: wsDisplayName,
        schoolName: wsSchoolName,
        workspaceName: wsLabel,
      });
      onAccessUpdated({
        ...adminAccess,
        profile: updated,
      });
      onNotify('បានរក្សាទុកព័ត៌មាន Workspace ផ្ទាល់ខ្លួនរួចរាល់!');
    } catch {
      onNotify('មិនអាចរក្សាទុកព័ត៌មាន Workspace បានទេ។', 'error');
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleReviewDecision = async (
    targetReq: AdminRequest,
    decision: 'approved' | 'rejected' | 'revoked'
  ) => {
    if (!user || !adminAccess.isSuperAdmin || busyUid) return;
    setBusyUid(targetReq.uid);
    try {
      await reviewAdminRequest(
        user.uid,
        targetReq,
        decision,
        reviewNotes[targetReq.uid] ?? ''
      );
      await loadDirectory();
      const actionLabel =
        decision === 'approved'
          ? 'បានអនុម័តគណនី Admin'
          : decision === 'rejected'
            ? 'បានបដិសេធសំណើ'
            : 'បានផ្អាកសិទ្ធិ Admin';
      onNotify(`${actionLabel} សម្រាប់ ${targetReq.displayName} រួចរាល់!`);
    } catch {
      onNotify('មិនអាចអនុវត្តសកម្មភាពបានទេ សូមសាកល្បងម្តងទៀត។', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleAdminStatus = async (
    targetAdmin: AdminProfile,
    nextStatus: 'active' | 'revoked'
  ) => {
    if (!user || !adminAccess.isSuperAdmin || busyUid) return;
    setBusyUid(targetAdmin.uid);
    try {
      await setAdminAccountStatus(user.uid, targetAdmin, nextStatus);
      await loadDirectory();
      onNotify(
        nextStatus === 'active'
          ? `បានបើកសិទ្ធិ Admin ឡើងវិញសម្រាប់ ${targetAdmin.displayName}`
          : `បានផ្អាកសិទ្ធិ Admin សម្រាប់ ${targetAdmin.displayName}`,
        nextStatus === 'active' ? 'success' : 'info'
      );
    } catch {
      onNotify('មិនអាចផ្លាស់ប្តូរស្ថានភាព Admin បានទេ។', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const isRevoked =
    adminAccess.profile?.status === 'revoked' || adminAccess.request?.status === 'revoked';

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="bg-slate-900 px-4 sm:px-5 py-3.5 sm:py-4 flex justify-between items-center text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-indigo-500/20 border border-indigo-400/30 p-2 rounded-xl shrink-0">
              <ShieldCheck className="w-5 h-5 text-indigo-300" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base leading-tight truncate">
                គណនី Admin និងការអនុម័ត
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                Admin ផ្សេង ទិន្នន័យដាច់ដោយឡែក · ស្នើសុំ និងអនុម័តសិទ្ធិ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white hover:bg-white/10 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer shrink-0"
            aria-label="បិទ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Super Admin Tab Switcher */}
        {user && adminAccess.isSuperAdmin && (
          <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-5 flex items-center gap-2 overflow-x-auto shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className={`min-h-[44px] px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'approvals'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>អនុម័តសំណើ Admin</span>
              {pendingCount > 0 && (
                <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`min-h-[44px] px-3 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === 'account'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Crown className="w-4 h-4 text-amber-500 shrink-0" />
              <span>គណនី និងទិន្នន័យរបស់ខ្ញុំ</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {!authReady || loadingAccess ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs sm:text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              <span>កំពុងពិនិត្យស្ថានភាពគណនី Admin...</span>
            </div>
          ) : !user ? (
            /* Signed-Out State */
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="font-bold text-sm sm:text-base text-slate-900">
                  ចូលគណនី Google ដើម្បីស្នើសុំ ឬប្រើគណនី Admin
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  គណនី Admin នីមួយៗមានបណ្ណាល័យឯកសារ ប្រភេទឯកសារ និងហត្ថលេខាដាច់ដោយឡែកពីគ្នា
                  បន្ទាប់ពីត្រូវបានអនុម័តដោយ Super Admin។
                </p>
              </div>
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-xs cursor-pointer"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{signingIn ? 'កំពុងភ្ជាប់គណនី Google...' : 'ចូលគណនី Google'}</span>
              </button>
              <AuthErrorBanner
                error={authError}
                signingIn={signingIn}
                onRetryRedirect={onSignInRedirect}
              />
            </div>
          ) : activeTab === 'approvals' && adminAccess.isSuperAdmin ? (
            /* SUPER ADMIN APPROVAL MANAGEMENT VIEW */
            <div className="space-y-4">
              {/* Top Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="grid grid-cols-2 sm:flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setDirectoryView('requests')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      directoryView === 'requests'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>សំណើសុំ ({toKhmerNum(allRequests.length)})</span>
                    {pendingCount > 0 && (
                      <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full tabular-nums">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectoryView('admins')}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center whitespace-nowrap ${
                      directoryView === 'admins'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    បញ្ជី Admin ({toKhmerNum(allAdmins.length)})
                  </button>
                </div>

                <button
                  type="button"
                  disabled={loadingDirectory}
                  onClick={() => void loadDirectory()}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDirectory ? 'animate-spin' : ''}`} />
                  <span>ធ្វើបច្ចុប្បន្នភាព</span>
                </button>
              </div>

              {/* Search & Status Filters */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="ស្វែងរកតាមឈ្មោះ អ៊ីមែល ឬសាលារៀន..."
                    className="w-full min-h-[42px] pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white"
                  />
                </div>
                {directoryView === 'requests' && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'pending', label: 'រង់ចាំ' },
                        { id: 'approved', label: 'អនុម័ត' },
                        { id: 'rejected', label: 'បដិសេធ' },
                        { id: 'all', label: 'ទាំងអស់' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                          statusFilter === f.id
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Isolation Note */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-[11px] sm:text-xs text-indigo-900 flex items-start gap-2">
                <Database className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  គោលការណ៍ <strong>Admin ផ្សេង ទិន្នន័យផ្សេង</strong>៖ Admin នីមួយៗគ្រប់គ្រង
                  និងមើលឃើញតែឯកសារវិញ្ញាសាផ្ទាល់ខ្លួនប៉ុណ្ណោះ។
                </span>
              </div>

              {loadingDirectory ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-indigo-600">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>កំពុងទាញយកទិន្នន័យសំណើ...</span>
                </div>
              ) : directoryView === 'requests' ? (
                filteredRequests.length === 0 ? (
                  <div className="text-center py-8 px-4 border-2 border-dashed border-slate-200 rounded-2xl text-slate-500 text-xs space-y-1">
                    <Users className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="font-semibold text-slate-700">
                      មិនមានសំណើសុំគណនី Admin ក្នុងផ្នែកនេះទេ
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredRequests.map((req) => {
                      const isBusy = busyUid === req.uid;
                      return (
                        <div
                          key={req.uid}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-slate-900">
                                  {req.displayName}
                                </span>
                                <RequestStatusBadge status={req.status} />
                              </div>
                              <div className="text-xs text-slate-600 break-all">{req.email}</div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Building2 className="w-3.5 h-3.5" /> {req.schoolName}
                                </span>
                                {req.phone && (
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="w-3.5 h-3.5" /> {req.phone}
                                  </span>
                                )}
                                <span className="tabular-nums">
                                  ស្នើសុំ៖ {formatDateKm(req.createdAtMs)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {req.note && (
                            <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                              <span className="font-semibold text-slate-500">មូលហេតុ៖ </span>
                              {req.note}
                            </div>
                          )}

                          {req.reviewNote && (
                            <div className="text-[11px] text-slate-600 bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-1.5">
                              <span className="font-semibold">កំណត់សម្គាល់ការពិនិត្យ៖ </span>
                              {req.reviewNote}
                            </div>
                          )}

                          {/* Review Note & Actions */}
                          <div className="flex flex-col sm:flex-row gap-2 pt-1 border-t border-slate-100">
                            <input
                              type="text"
                              value={reviewNotes[req.uid] ?? ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({
                                  ...prev,
                                  [req.uid]: e.target.value,
                                }))
                              }
                              placeholder="កំណត់សម្គាល់ការអនុម័ត / បដិសេធ (ស្រេចចិត្ត)..."
                              className="flex-1 min-h-[40px] px-3 py-1.5 border border-slate-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white"
                            />
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {(req.status === 'pending' ||
                                req.status === 'rejected' ||
                                req.status === 'revoked') && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReviewDecision(req, 'approved')}
                                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {req.status === 'revoked' ? 'បើកសិទ្ធិឡើងវិញ' : 'អនុម័ត'}
                                  </span>
                                </button>
                              )}

                              {req.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReviewDecision(req, 'rejected')}
                                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>បដិសេធ</span>
                                </button>
                              )}

                              {req.status === 'approved' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleReviewDecision(req, 'revoked')}
                                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <ShieldOff className="w-3.5 h-3.5" />
                                  <span>ផ្អាកសិទ្ធិ</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : filteredAdmins.length === 0 ? (
                <div className="text-center py-8 px-4 border-2 border-dashed border-slate-200 rounded-2xl text-slate-500 text-xs">
                  មិនទាន់មានគណនី Admin ផ្សេងទៀតនៅឡើយទេ
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAdmins.map((adm) => {
                    const isBusy = busyUid === adm.uid;
                    const isSelfSuper = adm.role === 'super_admin';
                    return (
                      <div
                        key={adm.uid}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm text-slate-900 break-words">
                              {adm.displayName}
                            </span>
                            {isSelfSuper ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                                <Crown className="w-3.5 h-3.5 shrink-0" /> Super Admin
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" /> Admin
                              </span>
                            )}
                            {adm.status === 'active' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> សកម្ម
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
                                <ShieldOff className="w-3.5 h-3.5 shrink-0" /> បានផ្អាក
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 break-all">{adm.email}</div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            {adm.schoolName && (
                              <span className="inline-flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5" /> {adm.schoolName}
                              </span>
                            )}
                            {adm.workspaceName && (
                              <span>Workspace៖ {adm.workspaceName}</span>
                            )}
                          </div>
                        </div>

                        {!isSelfSuper && (
                          <div className="pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                            {adm.status === 'active' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleAdminStatus(adm, 'revoked')}
                                className="min-h-[40px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ShieldOff className="w-3.5 h-3.5" />
                                )}
                                <span>ផ្អាកសិទ្ធិ</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleAdminStatus(adm, 'active')}
                                className="min-h-[40px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>បើកសិទ្ធិវិញ</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* MY ACCOUNT / REQUEST VIEW */
            <div className="space-y-4">
              {/* Signed-In User Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-10 h-10 rounded-full border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm shrink-0">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {user.displayName || user.email}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{user.email}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-200/80 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onRefreshAccess()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-200 border border-slate-200 bg-white cursor-pointer whitespace-nowrap"
                    title="ពិនិត្យស្ថានភាពឡើងវិញ"
                  >
                    <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                    <span>ពិនិត្យស្ថានភាព</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 bg-white cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>ចាកចេញ</span>
                  </button>
                </div>
              </div>

              {adminAccess.isApprovedAdmin && adminAccess.profile ? (
                /* APPROVED ADMIN WORKSPACE */
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                        {adminAccess.isSuperAdmin ? (
                          <Crown className="w-4 h-4 text-amber-600" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        )}
                        <span>
                          {adminAccess.isSuperAdmin
                            ? 'គណនី Super Admin (អនុម័តពេញសិទ្ធិ)'
                            : 'គណនី Admin បានអនុម័ត (សកម្ម)'}
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-800 bg-white border border-emerald-200 px-2.5 py-0.5 rounded-md tabular-nums">
                        ឯកសារផ្ទាល់ខ្លួន៖ {toKhmerNum(ownCloudCount)} Cloud ·{' '}
                        {toKhmerNum(ownLocalCount)} ក្នុងម៉ាស៊ីន
                      </span>
                    </div>
                    <p className="text-xs text-emerald-900 leading-relaxed">
                      <strong>ទិន្នន័យដាច់ដោយឡែក (Admin ផ្សេង ទិន្នន័យផ្សេង)៖</strong>{' '}
                      ឯកសារវិញ្ញាសា ប្រភេទឯកសារ និងការកំណត់របស់គណនីនេះត្រូវបានរក្សាទុកដាច់ដោយឡែក
                      មិនអាចមើលឃើញ ឬលាយឡំជាមួយ Admin ផ្សេងទៀតឡើយ។
                    </p>
                  </div>

                  <form
                    onSubmit={(e) => void handleSaveWorkspace(e)}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <h4 className="font-bold text-xs sm:text-sm text-slate-800">
                      ព័ត៌មាន Workspace ផ្ទាល់ខ្លួនរបស់ Admin
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-semibold text-slate-700">
                          ឈ្មោះគ្រូ / Admin
                        </span>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={wsDisplayName}
                          onChange={(e) => setWsDisplayName(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-semibold text-slate-700">
                          ឈ្មោះសាលារៀន / គ្រឹះស្ថាន
                        </span>
                        <input
                          type="text"
                          maxLength={200}
                          value={wsSchoolName}
                          onChange={(e) => setWsSchoolName(e.target.value)}
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </label>
                    </div>
                    <label className="space-y-1 block">
                      <span className="text-xs font-semibold text-slate-700">
                        ឈ្មោះ Workspace (សម្រាប់សម្គាល់គណនី)
                      </span>
                      <input
                        type="text"
                        maxLength={120}
                        value={wsLabel}
                        onChange={(e) => setWsLabel(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={savingWorkspace}
                        className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {savingWorkspace ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>រក្សាទុកព័ត៌មាន Workspace</span>
                      </button>

                      {onApplyProfileToWorksheet && (
                        <button
                          type="button"
                          onClick={() => {
                            onApplyProfileToWorksheet(wsSchoolName, wsDisplayName);
                            onNotify('បានអនុវត្តឈ្មោះសាលា និងឈ្មោះគ្រូលើឯកសារបច្ចុប្បន្ន!');
                          }}
                          className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          <Building2 className="w-4 h-4 text-indigo-600" />
                          <span>ដាក់ឈ្មោះសាលា/គ្រូលើឯកសារនេះ</span>
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              ) : isRevoked ? (
                /* REVOKED ACCOUNT BANNER */
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-rose-800 font-bold text-sm">
                    <ShieldOff className="w-5 h-5" />
                    <span>គណនី Admin ត្រូវបានផ្អាកសិទ្ធិ</span>
                  </div>
                  <p className="text-xs text-rose-700 leading-relaxed">
                    សិទ្ធិប្រើប្រាស់ Cloud Admin របស់អ្នកត្រូវបានផ្អាកដោយ Super Admin។
                    អ្នកនៅតែអាចរក្សាទុកឯកសារក្នុងឧបករណ៍ផ្ទាល់ខ្លួនបាន
                    ឬទាក់ទង Super Admin ដើម្បីបើកសិទ្ធិឡើងវិញ។
                  </p>
                  {adminAccess.request?.reviewNote && (
                    <div className="text-xs text-rose-900 bg-white border border-rose-200 rounded-lg px-3 py-2">
                      <span className="font-semibold">កំណត់សម្គាល់៖ </span>
                      {adminAccess.request.reviewNote}
                    </div>
                  )}
                </div>
              ) : (
                /* REQUEST / PENDING / REJECTED FORM */
                <div className="space-y-4">
                  {adminAccess.request?.status === 'pending' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-xs sm:text-sm text-amber-900">
                          <Clock className="w-4 h-4 text-amber-600" />
                          សំណើរបស់អ្នកកំពុងរង់ចាំការអនុម័ត
                        </span>
                        <RequestStatusBadge status="pending" />
                      </div>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        សំណើសុំគណនី Admin ត្រូវបានបញ្ជូនទៅ Super Admin រួចហើយ។
                        បន្ទាប់ពីអនុម័ត អ្នកនឹងទទួលបានកន្លែងរក្សាទុកទិន្នន័យ Cloud ដាច់ដោយឡែកផ្ទាល់ខ្លួន។
                      </p>
                    </div>
                  )}

                  {adminAccess.request?.status === 'rejected' && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-xs sm:text-sm text-rose-900">
                          <AlertCircle className="w-4 h-4 text-rose-600" />
                          សំណើត្រូវបានបដិសេធ — អាចកែសម្រួលហើយស្នើសុំម្តងទៀត
                        </span>
                        <RequestStatusBadge status="rejected" />
                      </div>
                      {adminAccess.request.reviewNote && (
                        <p className="text-xs text-rose-800 bg-white border border-rose-200 rounded-lg px-3 py-1.5">
                          <span className="font-semibold">មូលហេតុ៖ </span>
                          {adminAccess.request.reviewNote}
                        </p>
                      )}
                    </div>
                  )}

                  {!adminAccess.request && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900 leading-relaxed">
                      បំពេញព័ត៌មានខាងក្រោមដើម្បីស្នើសុំ <strong>គណនី Admin ឯករាជ្យ</strong>
                      សម្រាប់រក្សាទុកវិញ្ញាសា និងទិន្នន័យលើ Cloud ដាច់ដោយឡែកពី Admin ដទៃ។
                    </div>
                  )}

                  <form
                    onSubmit={(e) => void handleSubmitRequest(e)}
                    className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <span className="text-xs font-semibold text-slate-700">
                          ឈ្មោះគ្រូ / Admin *
                        </span>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={reqName}
                          onChange={(e) => setReqName(e.target.value)}
                          placeholder="ឧ. លោកគ្រូ សុខ ដារ៉ា"
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </label>
                      <label className="space-y-1 block">
                        <span className="text-xs font-semibold text-slate-700">
                          ឈ្មោះសាលារៀន / គ្រឹះស្ថាន *
                        </span>
                        <input
                          type="text"
                          required
                          maxLength={200}
                          value={reqSchool}
                          onChange={(e) => setReqSchool(e.target.value)}
                          placeholder="ឧ. វិទ្យាល័យ ព្រះស៊ីសុវត្ថិ"
                          className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <span className="text-xs font-semibold text-slate-700">
                        លេខទូរស័ព្ទ ឬ Telegram (ស្រេចចិត្ត)
                      </span>
                      <input
                        type="text"
                        maxLength={60}
                        value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        placeholder="ឧ. 012 345 678 / @username"
                        className="w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </label>

                    <label className="space-y-1 block">
                      <span className="text-xs font-semibold text-slate-700">
                        មូលហេតុ ឬព័ត៌មានបន្ថែម (ស្រេចចិត្ត)
                      </span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={reqNote}
                        onChange={(e) => setReqNote(e.target.value)}
                        placeholder="ឧ. បង្រៀនគណិតវិទ្យា ថ្នាក់ទី ៩ និងទី ១២..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                      />
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={submittingReq}
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                      >
                        {submittingReq ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>
                          {adminAccess.request
                            ? adminAccess.request.status === 'rejected'
                              ? 'ផ្ញើសំណើឡើងវិញ'
                              : 'ធ្វើបច្ចុប្បន្នភាពសំណើ'
                            : 'ផ្ញើសំណើសុំគណនី Admin'}
                        </span>
                      </button>

                      {adminAccess.request && (
                        <button
                          type="button"
                          disabled={submittingReq}
                          onClick={() => void handleWithdraw()}
                          className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ដកសំណើវិញ</span>
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-4 sm:px-5 py-3 border-t border-slate-200 flex justify-between items-center gap-3 shrink-0">
          <span className="text-[11px] text-slate-500 truncate">
            {user
              ? adminAccess.isApprovedAdmin
                ? `ទិន្នន័យផ្ទាល់ខ្លួនរបស់ ${user.email}`
                : 'បច្ចុប្បន្នកំពុងរក្សាទុកក្នុងឧបករណ៍'
              : 'សូមភ្ជាប់គណនី Google ដើម្បីប្រើសិទ្ធិ Admin'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
          >
            បិទ
          </button>
        </div>
      </div>
    </div>
  );
};
