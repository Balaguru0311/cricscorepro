// Moving the scoring of a match from one phone to another.
import { getMatch, putDownloaded, type SavedMatch } from '../db/matches';
import { api, ApiError, signedInName } from './api';
import { lock, lockCode, unlock } from './locks';
import { sync } from './sync';

/** fetch fails with a TypeError when there is no network; say that in plain words. */
function needNetwork(error: unknown): never {
  if (error instanceof TypeError) throw new Error('This needs a network connection.');
  throw error;
}

const newCode = (id: string) => api<{ code: string }>('POST', `/matches/${id}/handover`, {}).catch(needNetwork);

/** Sends the latest balls, gets a code and stops this phone from scoring. */
export async function handOver(id: string) {
  if (!signedInName()) throw new Error('Sign in under History first.');
  await sync(id, false);
  const match = await getMatch(id);
  if (!match || match.syncedAt !== match.updatedAt) {
    throw new Error('The latest balls are not saved online yet. Check the network and try again.');
  }
  lock(id, (await newCode(id)).code);
}

/** Fetches the match a code belongs to. The caller opens it, then unlocks it. */
export async function claim(code: string): Promise<SavedMatch> {
  if (!signedInName()) throw new Error('Sign in under History first.');
  const match = await api<SavedMatch>('POST', '/handover', { code: code.trim().toUpperCase() }).catch(needNetwork);
  await putDownloaded(match);
  return match;
}

/** Cancels a code that nobody has used, so this phone carries on. */
export async function cancelHandover(id: string) {
  try {
    await api('DELETE', `/matches/${id}/handover`);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'notScorer') {
      lock(id, '');
      throw new Error('The code has been used. Ask the new scorer for a code.', { cause: error });
    }
    needNetwork(error);
  }
  unlock(id);
}

/** Stops this phone at once if another one is scoring, before a ball is tapped. */
export async function checkScorer(id: string) {
  if (!signedInName() || lockCode(id) !== null) return;
  try {
    const { here } = await api<{ here: boolean }>('GET', `/matches/${id}/handover`);
    if (!here) lock(id, '');
  } catch {
    // Offline, or not saved online yet: the upload is checked later anyway.
  }
}
