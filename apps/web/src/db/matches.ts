// Every started match, kept in the phone's database (IndexedDB).
import type { MatchEvent } from '@cricscore/engine';
import type { Draft } from '../features/setup/draft';

export interface SavedMatch {
  id: string;
  updatedAt: number;
  draft: Draft;
  events: MatchEvent[];
  /** The updatedAt that the server has. Different or missing means it still has to be sent. */
  syncedAt?: number;
  /** Which kind of upload the server last got. Older ones are sent once more. */
  sent?: number;
  /** Another account started this match, so it is not counted in this scorer's statistics. */
  guest?: boolean;
}

export const SENT = 2; // 2: includes the summary shown in Live and Results

const STORE = 'matches';
let opened: Promise<IDBDatabase> | null = null;

function open() {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('cricscore', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opened = null;
      reject(request.error);
    };
  });
  return opened;
}

/** Runs one request and resolves once it is safely written. */
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Matches deleted here that the server still has to be told about.
const DELETED = 'cricscore2_deleted';

export function pendingDeletions(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DELETED) ?? '[]') as string[];
  } catch {
    return [];
  }
}

function setDeletions(ids: string[]) {
  try {
    localStorage.setItem(DELETED, JSON.stringify(ids));
  } catch {
    // Without storage the deleted match may return from the server.
  }
}

export const forgetDeletion = (id: string) => setDeletions(pendingDeletions().filter((d) => d !== id));
const changed = () => window.dispatchEvent(new Event('matches-changed'));
export const getMatch = (id: string) => run<SavedMatch | undefined>('readonly', (s) => s.get(id));

/** Saves only a real change, so that opening a match does not make it look newer. */
export async function saveMatch(match: SavedMatch) {
  const old = await getMatch(match.id);
  const content = (m: SavedMatch) => JSON.stringify([m.draft, m.events]);
  if (old && content(old) === content(match)) return;
  // Always later than the copy before, even if it came from a phone whose clock is ahead.
  const updatedAt = Math.max(match.updatedAt, (old?.updatedAt ?? 0) + 1);
  await run('readwrite', (s) => s.put({ ...match, updatedAt, guest: old?.guest }));
  forgetDeletion(match.id);
  changed();
}

export async function deleteMatch(id: string) {
  await run('readwrite', (s) => s.delete(id));
  setDeletions([...new Set([...pendingDeletions(), id])]);
  changed();
}

export async function markSynced(id: string, updatedAt: number) {
  const match = await getMatch(id);
  if (match?.updatedAt === updatedAt) await run('readwrite', (s) => s.put({ ...match, syncedAt: updatedAt, sent: SENT }));
}

export const putDownloaded = (match: SavedMatch) =>
  run('readwrite', (s) => s.put({ ...match, syncedAt: match.updatedAt, sent: SENT }));

export const listMatches = async () => {
  const all = await run<SavedMatch[]>('readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
};
