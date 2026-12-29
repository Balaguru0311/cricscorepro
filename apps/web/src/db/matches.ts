// Every started match, kept in the phone's database (IndexedDB).
import type { MatchEvent } from '@cricscore/engine';
import type { Draft } from '../features/setup/draft';

export interface SavedMatch {
  id: string;
  updatedAt: number;
  draft: Draft;
  events: MatchEvent[];
}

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

export const saveMatch = (match: SavedMatch) => run('readwrite', (s) => s.put(match));
export const deleteMatch = (id: string) => run('readwrite', (s) => s.delete(id));
export const listMatches = async () => {
  const all = await run<SavedMatch[]>('readonly', (s) => s.getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
};
