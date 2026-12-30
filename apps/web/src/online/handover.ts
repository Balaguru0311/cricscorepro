// Moving the scoring of a match from one phone to another.
import { getMatch, putDownloaded, type SavedMatch } from '../db/matches';
import { api, signedInName } from './api';
import { lock } from './locks';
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

export const takeBack = async (id: string) => claim((await newCode(id)).code);
