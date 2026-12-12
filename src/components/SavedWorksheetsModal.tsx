import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Clock,
  Cloud,
  CopyPlus,
  Crown,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Loader2,
  LogIn,
  LogOut,
  Save,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  X,
} from 'lucide-react';
import { AdminAccessState } from '../services/adminService';
import { SavedWorksheetRecord } from '../services/worksheetStorage';
import { toKhmerNum } from '../types/worksheet';

interface SavedWorksheetsModalProps {
  open: boolean;
  user: User | null;
  authReady: boolean;
  adminAccess: AdminAccessState;
  loadingCloud: boolean;
  saving: boolean;
  activeDocId: string | null;
  activeDocSource: 'cloud' | 'local' | null;
  cloudWorksheets: SavedWorksheetRecord[];
  localWorksheets: SavedWorksheetRecord[];
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAdminPortal: () => void;
  onSaveCurrent: () => void;
  onSaveAsNew: () => void;
  onCreateNew: () => void;
  onOpenWorksheet: (record: SavedWorksheetRecord) => void;
  onDeleteWorksheet: (record: SavedWorksheetRecord) => void;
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

export const SavedWorksheetsModal: React.FC<SavedWorksheetsModalProps> = ({
  open,
  user,
  authReady,
  adminAccess,
  loadingCloud,
  saving,
  activeDocId,
  activeDocSource,
  cloudWorksheets,
  localWorksheets,
  onClose,
  onSignIn,
  onSignOut,
  onOpenAdminPortal,
  onSaveCurrent,
  onSaveAsNew,
  onCreateNew,
  onOpenWorksheet,
  onDeleteWorksheet,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const combinedList = useMemo(() => {
    const all = [...cloudWorksheets, ...localWorksheets];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.docType.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.grade.toLowerCase().includes(q)
    );
  }, [cloudWorksheets, localWorksheets, searchTerm]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 px-4 sm:px-5 py-3.5 sm:py-4 flex justify-between items-center text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-white/20 p-2 rounded-xl shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base leading-tight truncate">
                បណ្ណាល័យឯកសារបានរក្សាទុក
              </h3>
              <p className="text-[11px] text-indigo-100 truncate">
                រក្សាទុក បើកកែសម្រួល លុប ឬបង្កើតឯកសារថ្មី
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white hover:bg-white/10 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer shrink-0"
            aria-label="បិទ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Cloud Sync / Admin Account Isolation Banner */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-wrap items-center justify-between gap-2.5">
            {!authReady ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>កំពុងពិនិត្យស្ថានភាពគណនី...</span>
              </div>
            ) : user ? (
              <>
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-9 h-9 rounded-full border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 flex flex-wrap items-center gap-1.5">
                      <span className="truncate">{user.displayName || user.email}</span>
                      {adminAccess.isSuperAdmin ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded-md">
                          <Crown className="w-3 h-3" /> Super Admin
                        </span>
                      ) : adminAccess.isApprovedAdmin ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md">
                          <Cloud className="w-3 h-3" /> Admin ឯករាជ្យ
                        </span>
                      ) : adminAccess.request?.status === 'pending' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded-md">
                          <Clock className="w-3 h-3" /> រង់ចាំអនុម័ត
                        </span>
                      ) : adminAccess.profile?.status === 'revoked' ||
                        adminAccess.request?.status === 'revoked' ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded-md">
                          <ShieldOff className="w-3 h-3" /> បានផ្អាកសិទ្ធិ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-700 bg-slate-200 px-1.5 py-0.5 rounded-md">
                          មិនទាន់អនុម័ត Cloud
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {adminAccess.isApprovedAdmin
                        ? `${user.email} · ទិន្នន័យ Cloud ដាច់ដោយឡែក`
                        : `${user.email} · រក្សាទុកក្នុងឧបករណ៍រហូតដល់ Admin ត្រូវបានអនុម័ត`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenAdminPortal}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-indigo-700 hover:bg-indigo-100 border border-indigo-200 bg-indigo-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {adminAccess.isApprovedAdmin ? 'គណនី Admin' : 'ស្នើសុំ / ពិនិត្យសិទ្ធិ'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 border border-slate-200 bg-white cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>ចាកចេញ</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs text-slate-600 leading-relaxed flex-1 min-w-[200px]">
                  <span className="font-semibold text-slate-800 block">
                    រក្សាទុកក្នុងឧបករណ៍ ឬស្នើសុំគណនី Admin
                  </span>
                  <span>
                    Admin នីមួយៗមានទិន្នន័យ Cloud ដាច់ដោយឡែកពីគ្នា។ ចូលគណនី Google ដើម្បីស្នើសុំ ឬបើកទិន្នន័យផ្ទាល់ខ្លួន។
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>ភ្ជាប់គណនី Google</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Primary Document Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onSaveCurrent}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-xs cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{activeDocId ? 'ធ្វើបច្ចុប្បន្នភាព' : 'រក្សាទុកឯកសារនេះ'}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={onSaveAsNew}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold px-3 py-2 rounded-xl shadow-xs cursor-pointer"
            >
              <CopyPlus className="w-4 h-4" />
              <span>រក្សាទុកជាឯកសារថ្មី</span>
            </button>

            <button
              type="button"
              onClick={onCreateNew}
              className="min-h-[44px] flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 text-indigo-600" />
              <span>បង្កើតឯកសារថ្មីទទេ</span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ស្វែងរកតាមចំណងជើង មុខវិជ្ជា ឬប្រភេទឯកសារ..."
              className="w-full min-h-[42px] pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white"
            />
          </div>

          {/* List */}
          <div className="space-y-2.5">
            {loadingCloud && (
              <div className="flex items-center justify-center gap-2 py-4 text-xs text-indigo-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>កំពុងទាញយកឯកសារពី Cloud...</span>
              </div>
            )}

            {!loadingCloud && combinedList.length === 0 && (
              <div className="text-center py-8 px-4 border-2 border-dashed border-slate-200 rounded-2xl text-slate-500 text-xs space-y-1.5">
                <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="font-semibold text-slate-600">
                  មិនទាន់មានឯកសារបានរក្សាទុកនៅឡើយទេ
                </p>
                <p>ចុចប៊ូតុង «រក្សាទុកឯកសារនេះ» ខាងលើ ដើម្បីរក្សាទុកទុកប្រើពេលក្រោយ។</p>
              </div>
            )}

            {combinedList.map((item) => {
              const isActive =
                activeDocId === item.id && activeDocSource === item.source;
              const isConfirming = confirmDeleteId === `${item.source}:${item.id}`;

              return (
                <div
                  key={`${item.source}-${item.id}`}
                  className={`rounded-xl border p-3 transition-colors ${
                    isActive
                      ? 'border-indigo-400 bg-indigo-50/50'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700">
                          {item.docType}
                        </span>
                        {item.source === 'cloud' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Cloud className="w-3 h-3" /> Cloud
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                            <HardDrive className="w-3 h-3" /> ក្នុងម៉ាស៊ីន
                          </span>
                        )}
                        {isActive && (
                          <span className="text-[10px] font-bold text-indigo-600">
                            (កំពុងបើក)
                          </span>
                        )}
                      </div>

                      <h4 className="font-bold text-sm text-slate-800 truncate">
                        {item.title}
                      </h4>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        {item.subject && <span>មុខវិជ្ជា៖ {item.subject}</span>}
                        {item.grade && <span>{item.grade}</span>}
                        <span>{toKhmerNum(item.questionCount)} សំណួរ</span>
                        <span>កែចុងក្រោយ៖ {formatDateKm(item.updatedAtMs)}</span>
                      </div>
                    </div>

                    {/* Item Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenWorksheet(item)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        បើកប្រើ
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteWorksheet(item);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            បញ្ជាក់លុប
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[38px] px-2 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                          >
                            បោះបង់
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(`${item.source}:${item.id}`)}
                          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="លុបឯកសារ"
                          aria-label="លុបឯកសារ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-4 sm:px-5 py-3 border-t border-slate-200 flex justify-between items-center gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            សរុប {toKhmerNum(combinedList.length)} ឯកសារ
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
          >
            បិទ
          </button>
        </div>
      </div>
    </div>
  );
};
