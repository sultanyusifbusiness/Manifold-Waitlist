import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const TOTAL_SEATS = 100;
export const WAITLIST_META_PATH = 'waitlist_meta/founding';
export const WAITLIST_ENTRIES_PATH = 'waitlist_entries';

export const TRADES = [
  'Plumbing',
  'Electrical',
  'HVAC',
  'General Contracting',
  'Roofing & Exterior',
  'Other Trade',
] as const;

export type Trade = (typeof TRADES)[number];

export const NAME_MIN_LENGTH = 1;
export const NAME_MAX_LENGTH = 80;
export const EMAIL_MIN_LENGTH = 5;
export const EMAIL_MAX_LENGTH = 160;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface WaitlistMetaState {
  totalSeats: number;
  claimedSeats: number;
  remainingSeats: number;
  isFull: boolean;
}

export interface WaitlistReceipt {
  seatNumber: number;
  name: string;
  email: string;
  trade: Trade;
  claimedAtIso: string;
}

export interface WaitlistEntryRecord {
  id: string;
  name: string;
  email: string;
  trade: Trade;
  seatNumber: number;
  createdAt: Date | null;
}

const RECEIPT_STORAGE_KEY = 'manifold_founding_receipt_v1';

export function loadSavedReceipt(): WaitlistReceipt | null {
  try {
    const raw = window.localStorage.getItem(RECEIPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WaitlistReceipt>;
    if (
      typeof parsed.seatNumber === 'number' &&
      typeof parsed.name === 'string' &&
      typeof parsed.email === 'string' &&
      typeof parsed.trade === 'string' &&
      TRADES.includes(parsed.trade as Trade) &&
      typeof parsed.claimedAtIso === 'string'
    ) {
      return parsed as WaitlistReceipt;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveReceipt(receipt: WaitlistReceipt): void {
  try {
    window.localStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(receipt));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedReceipt(): void {
  try {
    window.localStorage.removeItem(RECEIPT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, EMAIL_MAX_LENGTH);
}

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX_LENGTH);
}

export function validateWaitlistInput(name: string, email: string, trade: string): string | null {
  const cleanName = normalizeName(name);
  const cleanEmail = normalizeEmail(email);

  if (cleanName.length < NAME_MIN_LENGTH || cleanName.length > NAME_MAX_LENGTH) {
    return 'Enter your full name to reserve a seat.';
  }
  if (
    cleanEmail.length < EMAIL_MIN_LENGTH ||
    cleanEmail.length > EMAIL_MAX_LENGTH ||
    !EMAIL_PATTERN.test(cleanEmail)
  ) {
    return 'Enter a valid email address so we can send your Google Play invite.';
  }
  if (!TRADES.includes(trade as Trade)) {
    return 'Select your primary trade.';
  }
  return null;
}

export async function fetchWaitlistMeta(): Promise<WaitlistMetaState> {
  try {
    const snap = await getDoc(doc(db, 'waitlist_meta', 'founding'));
    if (!snap.exists()) {
      return {
        totalSeats: TOTAL_SEATS,
        claimedSeats: 0,
        remainingSeats: TOTAL_SEATS,
        isFull: false,
      };
    }
    const data = snap.data();
    const totalSeats = typeof data.totalSeats === 'number' ? data.totalSeats : TOTAL_SEATS;
    const claimedSeats =
      typeof data.claimedSeats === 'number'
        ? Math.max(0, Math.min(totalSeats, data.claimedSeats))
        : 0;
    const remainingSeats = Math.max(0, totalSeats - claimedSeats);
    return {
      totalSeats,
      claimedSeats,
      remainingSeats,
      isFull: remainingSeats === 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, WAITLIST_META_PATH);
  }
}

export class WaitlistFullError extends Error {
  constructor() {
    super('All 100 Founding Member seats have been claimed.');
    this.name = 'WaitlistFullError';
  }
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('That email already has a Founding Member spot reserved.');
    this.name = 'DuplicateEmailError';
  }
}

export async function claimFoundingSpot(input: {
  name: string;
  email: string;
  trade: Trade;
}): Promise<{ receipt: WaitlistReceipt; meta: WaitlistMetaState }> {
  const cleanName = normalizeName(input.name);
  const cleanEmail = normalizeEmail(input.email);
  const validationError = validateWaitlistInput(cleanName, cleanEmail, input.trade);
  if (validationError) {
    throw new Error(validationError);
  }

  const emailHash = await sha256Hex(cleanEmail);
  const metaRef = doc(db, 'waitlist_meta', 'founding');
  const entryRef = doc(db, WAITLIST_ENTRIES_PATH, emailHash);

  let assignedSeat = 1;
  let totalSeats = TOTAL_SEATS;

  try {
    await runTransaction(db, async (tx) => {
      const metaSnap = await tx.get(metaRef);

      if (!metaSnap.exists()) {
        assignedSeat = 1;
        totalSeats = TOTAL_SEATS;
        tx.set(entryRef, {
          name: cleanName,
          email: cleanEmail,
          trade: input.trade,
          seatNumber: 1,
          createdAt: serverTimestamp(),
        });
        tx.set(metaRef, {
          totalSeats: TOTAL_SEATS,
          claimedSeats: 1,
          lastEntryHash: emailHash,
          updatedAt: serverTimestamp(),
        });
      } else {
        const metaData = metaSnap.data();
        totalSeats = typeof metaData.totalSeats === 'number' ? metaData.totalSeats : TOTAL_SEATS;
        const currentClaimed = typeof metaData.claimedSeats === 'number' ? metaData.claimedSeats : 0;

        if (currentClaimed >= totalSeats) {
          throw new WaitlistFullError();
        }

        assignedSeat = currentClaimed + 1;
        tx.set(entryRef, {
          name: cleanName,
          email: cleanEmail,
          trade: input.trade,
          seatNumber: assignedSeat,
          createdAt: serverTimestamp(),
        });
        tx.update(metaRef, {
          claimedSeats: assignedSeat,
          lastEntryHash: emailHash,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof WaitlistFullError) {
      throw error;
    }
    // Check if the transaction was denied because the email document already exists
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (message.includes('permission') || message.includes('insufficient')) {
      const currentMeta = await fetchWaitlistMeta().catch(() => null);
      if (currentMeta && currentMeta.isFull) {
        throw new WaitlistFullError();
      }
      // Log structured context while presenting a clear duplicate-email notice to the user
      console.warn('Waitlist write rejected (likely duplicate email hash):', emailHash.slice(0, 10));
      throw new DuplicateEmailError();
    }
    handleFirestoreError(error, OperationType.WRITE, `${WAITLIST_ENTRIES_PATH}/${emailHash}`);
  }

  const receipt: WaitlistReceipt = {
    seatNumber: assignedSeat,
    name: cleanName,
    email: cleanEmail,
    trade: input.trade,
    claimedAtIso: new Date().toISOString(),
  };

  saveReceipt(receipt);

  const meta: WaitlistMetaState = {
    totalSeats,
    claimedSeats: assignedSeat,
    remainingSeats: Math.max(0, totalSeats - assignedSeat),
    isFull: assignedSeat >= totalSeats,
  };

  return { receipt, meta };
}

export async function listWaitlistEntriesForAdmin(): Promise<WaitlistEntryRecord[]> {
  try {
    const q = query(
      collection(db, WAITLIST_ENTRIES_PATH),
      orderBy('seatNumber', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawCreated = data.createdAt;
      const createdAt = rawCreated instanceof Timestamp ? rawCreated.toDate() : null;
      return {
        id: docSnap.id,
        name: typeof data.name === 'string' ? data.name : '',
        email: typeof data.email === 'string' ? data.email : '',
        trade: TRADES.includes(data.trade as Trade) ? (data.trade as Trade) : 'Other Trade',
        seatNumber: typeof data.seatNumber === 'number' ? data.seatNumber : 0,
        createdAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, WAITLIST_ENTRIES_PATH);
  }
}

export function entriesToCsv(entries: WaitlistEntryRecord[]): string {
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = ['Seat', 'Name', 'Email', 'Trade', 'Claimed At'].join(',');
  const rows = entries.map((entry) =>
    [
      String(entry.seatNumber),
      escape(entry.name),
      escape(entry.email),
      escape(entry.trade),
      escape(entry.createdAt ? entry.createdAt.toISOString() : ''),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}
