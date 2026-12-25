import { FormEvent, RefObject, useState } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';
import {
  clearSavedReceipt,
  claimFoundingSpot,
  DuplicateEmailError,
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  Trade,
  TRADES,
  validateWaitlistInput,
  WaitlistFullError,
  WaitlistMetaState,
  WaitlistReceipt,
} from '../lib/waitlist';

interface WaitlistFormProps {
  meta: WaitlistMetaState;
  loadingMeta: boolean;
  metaError: string | null;
  receipt: WaitlistReceipt | null;
  onClaimSuccess: (receipt: WaitlistReceipt, meta: WaitlistMetaState) => void;
  onResetReceipt: () => void;
  emailInputRef?: RefObject<HTMLInputElement | null>;
}

export function WaitlistForm({
  meta,
  loadingMeta,
  metaError,
  receipt,
  onClaimSuccess,
  onResetReceipt,
  emailInputRef,
}: WaitlistFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [trade, setTrade] = useState<Trade>('Plumbing');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const progressPct = Math.min(100, Math.round((meta.claimedSeats / meta.totalSeats) * 100));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (meta.isFull) {
      setFormError('All 100 Founding Member seats have been claimed.');
      return;
    }

    const validationError = validateWaitlistInput(name, email, trade);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const result = await claimFoundingSpot({ name, email, trade });
      onClaimSuccess(result.receipt, result.meta);
      setName('');
      setEmail('');
    } catch (err) {
      if (err instanceof WaitlistFullError || err instanceof DuplicateEmailError) {
        setFormError(err.message);
      } else if (err instanceof Error && !err.message.startsWith('{')) {
        setFormError(err.message);
      } else {
        setFormError('Could not reserve your spot right now. Please try again in a moment.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyShareLink() {
    try {
      const url = window.location.origin + window.location.pathname;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handleAddAnother() {
    clearSavedReceipt();
    onResetReceipt();
    setFormError(null);
  }

  if (receipt) {
    return (
      <div className="bg-white border border-[#E2E6EA] rounded-xl p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E2E6EA]">
          <div>
            <p className="text-xs font-medium text-[#475569]">Founding Member spot reserved</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A] font-mono tabular-nums">
              Seat #{receipt.seatNumber} of {meta.totalSeats}
            </h2>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white">
            <Check className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>

        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-[#64748B]">Name</dt>
            <dd className="font-medium text-[#0F172A] text-right truncate max-w-[220px]">
              {receipt.name}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-[#64748B]">Email</dt>
            <dd className="font-medium text-[#0F172A] text-right truncate max-w-[220px]">
              {receipt.email}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-[#64748B]">Trade</dt>
            <dd className="font-medium text-[#0F172A] text-right">{receipt.trade}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-[#64748B]">Locked offer</dt>
            <dd className="font-medium text-[#0F172A] text-right">
              3 months free · 50% off for life
            </dd>
          </div>
        </dl>

        <p className="mt-5 pt-4 border-t border-[#E2E6EA] text-xs text-[#475569] leading-relaxed">
          We&apos;ll email your Google Play early-access link on launch day. No card is needed until
          after your free 3 months.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#0F172A] text-white rounded-lg hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                Link copied
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Copy waitlist link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAddAnother}
            className="px-3 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
          >
            Claim for another contractor
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E2E6EA] rounded-xl p-6 sm:p-7">
      <div className="pb-5 border-b border-[#E2E6EA]">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-sm font-semibold text-[#0F172A] font-mono tabular-nums">
            {loadingMeta
              ? 'Checking seat availability...'
              : meta.isFull
                ? 'Waitlist full'
                : `${meta.remainingSeats} of ${meta.totalSeats} seats remaining`}
          </span>
          <span className="text-xs text-[#64748B] font-mono tabular-nums">
            {meta.claimedSeats}/{meta.totalSeats} claimed
          </span>
        </div>

        <div
          className="mt-3 h-2 w-full bg-[#E2E6EA] rounded-sm overflow-hidden"
          role="progressbar"
          aria-valuenow={meta.claimedSeats}
          aria-valuemin={0}
          aria-valuemax={meta.totalSeats}
          aria-label="Founding Member seats claimed"
        >
          <div
            className="h-full bg-[#C2410C] transition-transform duration-300 origin-left"
            style={{ transform: `scaleX(${Math.max(progressPct / 100, meta.claimedSeats > 0 ? 0.02 : 0)})` }}
          />
        </div>

        {metaError && (
          <p className="mt-2.5 text-xs text-[#991B1B]" role="alert">
            {metaError}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="waitlist-name" className="block text-xs font-medium text-[#334155] mb-1.5">
              Full name
            </label>
            <input
              id="waitlist-name"
              type="text"
              autoComplete="name"
              maxLength={NAME_MAX_LENGTH}
              required
              disabled={submitting || meta.isFull}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="Mike Alvarez"
              className="w-full h-11 px-3.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 disabled:opacity-60 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="waitlist-trade" className="block text-xs font-medium text-[#334155] mb-1.5">
              Primary trade
            </label>
            <select
              id="waitlist-trade"
              disabled={submitting || meta.isFull}
              value={trade}
              onChange={(e) => setTrade(e.target.value as Trade)}
              className="w-full h-11 px-3 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:bg-white focus:border-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 disabled:opacity-60 transition-colors"
            >
              {TRADES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="waitlist-email" className="block text-xs font-medium text-[#334155] mb-1.5">
            Email address
          </label>
          <input
            ref={emailInputRef}
            id="waitlist-email"
            type="email"
            autoComplete="email"
            maxLength={EMAIL_MAX_LENGTH}
            required
            disabled={submitting || meta.isFull}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="mike@alvarezplumbing.com"
            className="w-full h-11 px-3.5 text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C2410C]/25 disabled:opacity-60 transition-colors"
          />
        </div>

        {formError && (
          <p className="text-xs font-medium text-[#991B1B]" role="alert">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || meta.isFull}
          className="w-full h-12 px-5 inline-flex items-center justify-center gap-2 text-sm font-semibold bg-[#C2410C] text-white rounded-lg hover:bg-[#9A3412] transition-colors whitespace-nowrap disabled:bg-[#94A3B8] disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A]"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Reserving seat...
            </>
          ) : meta.isFull ? (
            'All 100 Founding Seats Claimed'
          ) : (
            'Claim Founding Spot'
          )}
        </button>

        <p className="text-xs text-[#64748B] leading-relaxed">
          No credit card required today. Your spot locks 3 months free plus 50% off for life when
          Manifold opens on Google Play.
        </p>
      </form>
    </div>
  );
}
