// Temporary phone storage. Step 5 moves this to IndexedDB.
import { cleanName, newDraft, type Draft } from './draft';

const DRAFT = 'cricscore2_draft';
const SQUADS = 'cricscore2_squads';
const PLAYERS = 'cricscore2_players';

function read<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked. The match still works until the page is closed.
  }
}

const teamKey = (team: string) => cleanName(team).toLowerCase();

export const loadDraft = (): Draft => ({ ...newDraft(), ...read<Partial<Draft>>(DRAFT, {}) });
export const saveDraft = (d: Draft) => write(DRAFT, d);
export const knownPlayers = () => read<string[]>(PLAYERS, []);
export const lastSquad = (team: string) => read<Record<string, string[]>>(SQUADS, {})[teamKey(team)] ?? [];

export function rememberSquads(d: Draft) {
  const squads = read<Record<string, string[]>>(SQUADS, {});
  squads[teamKey(d.teams.A)] = d.squads.A;
  squads[teamKey(d.teams.B)] = d.squads.B;
  write(SQUADS, squads);
  const names = [...knownPlayers(), ...d.squads.A, ...d.squads.B, d.commonPlayer].filter(Boolean);
  const unique = new Map(names.map((n) => [n.toLowerCase(), n]));
  write(PLAYERS, [...unique.values()].sort((a, b) => a.localeCompare(b)));
}

/** Keeps a corrected spelling from leaving the old one behind in the saved lists. */
export function renameSaved(from: string, to: string) {
  const swap = (names: string[]) => [...new Set(names.map((n) => (n === from ? to : n)))];
  write(PLAYERS, swap(knownPlayers()));
  const squads = read<Record<string, string[]>>(SQUADS, {});
  write(SQUADS, Object.fromEntries(Object.entries(squads).map(([team, names]) => [team, swap(names)])));
}
