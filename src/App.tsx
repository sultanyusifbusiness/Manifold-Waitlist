import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Analytics } from '@vercel/analytics/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OwnerDrawer } from './components/OwnerDrawer';
import { WaitlistForm } from './components/WaitlistForm';
import { auth, OWNER_ADMIN_EMAIL, testConnection } from './lib/firebase';
import {
  fetchWaitlistMeta,
  loadSavedReceipt,
  TOTAL_SEATS,
  WaitlistMetaState,
  WaitlistReceipt,
} from './lib/waitlist';

function isOwnerHash(): boolean {
  return window.location.hash.toLowerCase() === '#owner';
}

function ManifoldPage() {
  const [meta, setMeta] = useState<WaitlistMetaState>({
    totalSeats: TOTAL_SEATS,
    claimedSeats: 0,
    remainingSeats: TOTAL_SEATS,
    isFull: false,
  });
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<WaitlistReceipt | null>(() => loadSavedReceipt());
  const [ownerDrawerOpen, setOwnerDrawerOpen] = useState<boolean>(() => isOwnerHash());
  const [isVerifiedOwner, setIsVerifiedOwner] = useState(false);

  const emailInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsVerifiedOwner(Boolean(user && user.emailVerified && user.email === OWNER_ADMIN_EMAIL));
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    function handleHashChange() {
      if (isOwnerHash()) {
        setOwnerDrawerOpen(true);
      }
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      await testConnection();
      try {
        const state = await fetchWaitlistMeta();
        if (active) {
          setMeta(state);
          setMetaError(null);
        }
      } catch {
        if (active) {
          setMetaError('Live seat count could not be loaded. Refresh to try again.');
        }
      } finally {
        if (active) {
          setLoadingMeta(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  function handleCloseOwnerDrawer() {
    setOwnerDrawerOpen(false);
    if (isOwnerHash()) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#0F172A] flex flex-col">
      <header className="h-16 border-b border-[#E2E6EA] bg-[#F4F6F8]">
        <div className="max-w-[1040px] mx-auto h-full px-6 flex items-center justify-between gap-8">
          <span className="text-xl font-bold tracking-tight text-[#0F172A] font-[var(--font-display)] whitespace-nowrap shrink-0">
            Manifold
          </span>

          {isVerifiedOwner && (
            <button
              type="button"
              onClick={() => setOwnerDrawerOpen(true)}
              className="text-sm font-medium text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
            >
              View waitlist
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center">
        <div className="w-full max-w-[1040px] mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-6 lg:pt-2">
              <p className="text-xs font-medium text-[#475569]">
                Google Play launch
                <span aria-hidden="true" className="mx-2 text-[#94A3B8]">
                  ·
                </span>
                First 100 Founding Members
              </p>

              <h1
                className="mt-4 font-bold tracking-tight text-[#0F172A] leading-[1.08]"
                style={{
                  fontSize: 'clamp(2rem, 3.6vw, 3rem)',
                  textWrap: 'balance',
                }}
              >
                Send invoices, track jobs, and take card payments from your truck in 30 seconds.
              </h1>

              <p className="mt-5 text-base text-[#475569] leading-relaxed max-w-[50ch]">
                Built for plumbers, electricians, and independent contractors. Join the first 100
                Founding Members to get 3 months free, plus 50% off for life when we launch on
                Google Play.
              </p>

              <dl className="mt-10 border-t border-[#E2E6EA] text-sm">
                <div className="py-3.5 border-b border-[#E2E6EA] flex items-baseline justify-between gap-6">
                  <dt className="font-semibold text-[#0F172A]">3 months free</dt>
                  <dd className="text-[#475569] text-right">Starts on Google Play launch day</dd>
                </div>
                <div className="py-3.5 border-b border-[#E2E6EA] flex items-baseline justify-between gap-6">
                  <dt className="font-semibold text-[#0F172A]">50% off for life</dt>
                  <dd className="text-[#475569] text-right">Locked in after your free trial</dd>
                </div>
                <div className="py-3.5 border-b border-[#E2E6EA] flex items-baseline justify-between gap-6">
                  <dt className="font-semibold text-[#0F172A] font-mono tabular-nums">
                    100 seats max
                  </dt>
                  <dd className="text-[#475569] text-right">No card required to hold your spot</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6">
              <WaitlistForm
                meta={meta}
                loadingMeta={loadingMeta}
                metaError={metaError}
                receipt={receipt}
                onClaimSuccess={(nextReceipt, nextMeta) => {
                  setReceipt(nextReceipt);
                  setMeta(nextMeta);
                }}
                onResetReceipt={() => setReceipt(null)}
                emailInputRef={emailInputRef}
              />
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E2E6EA] bg-[#F4F6F8]">
        <div className="max-w-[1040px] mx-auto px-6 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#64748B]">
          <span>Manifold · Android invoicing and field payments</span>
          <span>© 2026 Manifold</span>
        </div>
      </footer>

      <OwnerDrawer open={ownerDrawerOpen} onClose={handleCloseOwnerDrawer} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ManifoldPage />
      <Analytics />
    </ErrorBoundary>
  );
}
