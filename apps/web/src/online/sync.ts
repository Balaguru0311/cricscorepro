import { forgetDeletion, listMatches, markSynced, pendingDeletions, putDownloaded, SENT, type SavedMatch } from '../db/matches';
import { summary } from '../features/matches/summary';
import { linksDirty, loadLinks, storeLinks } from '../features/players/links';
import { mergeLinks, type Links } from '../features/players/names';
import { api, ApiError, rememberName, signedInName } from './api';
import { lock, lockCode } from './locks';
import { planSync, type Stamp } from './plan';

export type SyncState = 'off' | 'syncing' | 'done' | 'waiting';

let state: SyncState = 'off';
let running: Promise<void> | null = null;
let again = false;
let pullNext = false;
let latestId = '';

export const syncState = () => state;

function set(next: SyncState) {
  state = next;
  window.dispatchEvent(new Event('sync-state'));
}

/** A change is waiting to be sent, so stop saying it is saved. */
export function pending() {
  if (signedInName()) set('syncing');
}

/** The few lines shown in the Live and Results lists. */
function headline(match: SavedMatch) {
  try {
    const { scores, result } = summary(match);
    return { teams: [match.draft.teams.A, match.draft.teams.B], scores, result, venue: match.draft.venue };
  } catch {
    return undefined;
  }
}

/** Renames and merges made on any of this account's phones are combined. */
async function syncPlayers() {
  linksDirty(false);
  try {
    const remote = (await api<{ links: Links }>('GET', '/players')).links;
    const local = loadLinks();
    const links = mergeLinks(remote, local);
    const differs = (from: Links) => Object.keys(links).some((k) => from[k]?.at !== links[k]!.at);
    if (differs(remote)) await api('PUT', '/players', { links });
    if (differs(local)) storeLinks(links);
  } catch (error) {
    linksDirty(true);
    throw error;
  }
}

/** With pull off it only sends, which keeps scoring light on the network and the server. */
async function once(currentId: string, pull: boolean) {
  for (const id of pendingDeletions()) {
    try {
      await api('DELETE', `/matches/${id}`);
    } catch (error) {
      // 403: someone else started it, so it is only removed from this phone.
      if (!(error instanceof ApiError && error.status === 403)) throw error;
    }
    forgetDeletion(id);
  }
  if (pull || linksDirty()) await syncPlayers();
  const local = await listMatches();
  const remote = pull ? (await api<{ matches: Stamp[] }>('GET', '/matches')).matches : [];
  const { upload, download } = planSync(local, remote, pendingDeletions(), currentId);
  const toSend = local.filter(
    (m) => lockCode(m.id) === null && (upload.includes(m.id) || (m.sent !== SENT && !download.includes(m.id))),
  );

  for (const match of toSend) {
    try {
      const { draft, events, updatedAt } = match;
      await api('PUT', `/matches/${match.id}`, { draft, events, updatedAt, summary: headline(match) });
      await markSynced(match.id, updatedAt);
    } catch (error) {
      // 409: the server has a newer copy. 403: it is not ours to change. Carry on with the rest.
      if (!(error instanceof ApiError && (error.status === 409 || error.status === 403))) throw error;
      // Another phone has taken over the match on the scoring screen.
      if (error.code === 'notScorer' && match.id === currentId) lock(match.id, '');
    }
  }
  for (const id of download) await putDownloaded(await api<SavedMatch>('GET', `/matches/${id}`));
  if (download.length) window.dispatchEvent(new Event('matches-downloaded'));
}

async function loop() {
  set('syncing');
  try {
    do {
      again = false;
      const pull = pullNext;
      pullNext = false;
      await once(latestId, pull);
    } while (again);
    set('done');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      rememberName('');
      set('off');
    } else {
      set('waiting'); // usually no network; the next change or reconnection tries again
    }
  }
}

/** Sends what changed and, with pull, fetches what is missing. Safe to call at any time. */
export function sync(currentId: string, pull = true): Promise<void> {
  if (!signedInName()) {
    set('off');
    return Promise.resolve();
  }
  latestId = currentId;
  pullNext ||= pull;
  if (running) {
    again = true;
    return running;
  }
  running = loop().finally(() => {
    running = null;
  });
  return running;
}
