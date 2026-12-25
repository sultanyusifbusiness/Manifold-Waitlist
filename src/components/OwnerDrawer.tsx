import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { Download, Loader2, LogOut, X } from 'lucide-react';
import { auth, googleProvider, OWNER_ADMIN_EMAIL } from '../lib/firebase';
import {
  entriesToCsv,
  listWaitlistEntriesForAdmin,
  WaitlistEntryRecord,
} from '../lib/waitlist';

interface OwnerDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function OwnerDrawer({ open, onClose }: OwnerDrawerProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [entries, setEntries] = useState<WaitlistEntryRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!open || !user) {
      setEntries([]);
      setError(null);
      return;
    }

    const isOwner = user.emailVerified && user.email === OWNER_ADMIN_EMAIL;
    if (!isOwner) {
      setError('This account is not authorized to view waitlist records.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    listWaitlistEntriesForAdmin()
      .then((rows) => {
        if (!cancelled) {
          setEntries(rows);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load waitlist entries. Confirm your account has admin access.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, user]);

  if (!open) return null;

  async function handleSignIn() {
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setError('Sign-in was cancelled or blocked. Please allow the popup and try again.');
    }
  }

  async function handleSignOut() {
    await signOut(auth);
    setEntries([]);
    setError(null);
  }

  function handleExportCsv() {
    const csv = entriesToCsv(entries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'manifold-founding-waitlist.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-drawer-title"
    >
      <div className="w-full max-w-2xl max-h-[85vh] bg-white border border-[#E2E6EA] rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E2E6EA]">
          <div>
            <h2 id="owner-drawer-title" className="text-lg font-semibold text-[#0F172A]">
              Founding Member Waitlist
            </h2>
            <p className="text-xs text-[#64748B]">Owner access only</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close waitlist viewer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {!user ? (
            <div className="py-8 text-center">
              <p className="text-sm text-[#475569] max-w-sm mx-auto leading-relaxed">
                Sign in with the owner Google account to view claimed seats and export the list to
                CSV.
              </p>
              {error && (
                <p className="mt-3 text-xs text-[#991B1B]" role="alert">
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={handleSignIn}
                className="mt-6 px-5 py-2.5 text-sm font-medium bg-[#0F172A] text-white rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          ) : loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#475569]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading claimed seats...
            </div>
          ) : error ? (
            <div className="py-8 text-center">
              <p className="text-sm text-[#991B1B]">{error}</p>
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-lg hover:text-[#0F172A] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[#475569]">No seats have been claimed yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E6EA] text-xs text-[#64748B]">
                    <th className="py-2.5 pr-4 font-medium">Seat</th>
                    <th className="py-2.5 pr-4 font-medium">Name</th>
                    <th className="py-2.5 pr-4 font-medium">Email</th>
                    <th className="py-2.5 font-medium">Trade</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id} className="border-b border-[#F1F5F9]">
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-[#0F172A]">
                        #{entry.seatNumber}
                      </td>
                      <td className="py-2.5 pr-4 text-[#0F172A] whitespace-nowrap">{entry.name}</td>
                      <td className="py-2.5 pr-4 text-[#475569] whitespace-nowrap">{entry.email}</td>
                      <td className="py-2.5 text-[#475569] whitespace-nowrap">{entry.trade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {user && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[#E2E6EA] bg-[#F8FAFC]">
            <div className="flex items-center gap-3 text-xs text-[#64748B] truncate max-w-[260px]">
              <span className="truncate">{user.email}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-[#475569] hover:text-[#0F172A] font-medium cursor-pointer shrink-0"
              >
                Sign out
              </button>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-lg hover:bg-[#1E293B] disabled:bg-[#94A3B8] disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV ({entries.length})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
