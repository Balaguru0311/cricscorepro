import { forgetDeletion, listMatches, markSynced, pendingDeletions, putDownloaded, type SavedMatch } from '../db/matches';
import { api, ApiError, rememberName, signedInName } from './api';
import { planSync, type Stamp } from './plan';

export type SyncState = 'off' | 'syncing' | 'done' | 'waiting';

let state: SyncState = 'off';
let running = false;
let again = false;

export const syncState = () => state;

function set(next: SyncState) {
  state = next;
  window.dispatchEvent(new Event('sync-state'));
}

async function once(currentId: string) {
  for (const id of pendingDeletions()) {
    await api('DELETE', `/matches/${id}`);
    forgetDeletion(id);
  }
  const local = await listMatches();
  const { matches: remote } = await api<{ matches: Stamp[] }>('GET', '/matches');
  const { upload, download } = planSync(local, remote, pendingDeletions(), currentId);

  for (const match of local.filter((m) => upload.includes(m.id))) {
    try {
      const { draft, events, updatedAt } = match;
      await api('PUT', `/matches/${match.id}`, { draft, events, updatedAt });
      await markSynced(match.id, updatedAt);
    } catch (error) {
      // 409: the server has a newer copy. 403: it belongs to another account. Carry on with the rest.
      if (!(error instanceof ApiError && (error.status === 409 || error.status === 403))) throw error;
    }
  }
  for (const id of download) await putDownloaded(await api<SavedMatch>('GET', `/matches/${id}`));
  if (download.length) window.dispatchEvent(new Event('matches-downloaded'));
}

/** Sends what changed and fetches what is missing. Safe to call at any time. */
export async function sync(currentId: string): Promise<void> {
  if (!signedInName()) return set('off');
  if (running) {
    again = true;
    return;
  }
  running = true;
  set('syncing');
  try {
    do {
      again = false;
      await once(currentId);
    } while (again);
    set('done');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      rememberName('');
      set('off');
    } else {
      set('waiting'); // usually no network; the next change or reconnection tries again
    }
  } finally {
    running = false;
  }
}
