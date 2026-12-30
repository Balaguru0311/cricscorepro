// What anyone may read without signing in.
import { api } from '../../online/api';
import type { SavedMatch } from '../../db/matches';

export interface Headline {
  id: string;
  teams: string[];
  scores: string[];
  result: string | null;
  venue: string;
}
export type Kind = 'live' | 'done';

export const listPublic = async (kind: Kind) =>
  (await api<{ matches: Headline[] }>('GET', `/public/matches?status=${kind}`)).matches;

export const getPublic = (id: string) => api<SavedMatch>('GET', `/public/matches/${id}`);

export const liveAddress = (id: string, page: { protocol: string; host: string }) =>
  `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}/api/public/matches/${id}/live`;
