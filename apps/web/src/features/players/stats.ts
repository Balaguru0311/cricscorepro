// Batting and bowling figures, worked out from the balls of finished matches.
import type { SavedMatch } from '../../db/matches';
import { summary } from '../matches/summary';
import { startedAt } from '../setup/draft';
import { currentName, nameKey, type Links } from './names';

export interface Filter {
  by: 'all' | 'day' | 'month' | 'tournament';
  value: string;
}

export interface PlayerStats {
  name: string;
  matches: number;
  innings: number;
  notOuts: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  best: number;
  bestNotOut: boolean;
  bowled: number;
  conceded: number;
  wickets: number;
  bestWickets: number;
  bestRuns: number;
}

/** The phone's own date, as date and month boxes give it: 2026-12-30. */
export function dayOf(time: number) {
  const d = new Date(time);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function inFilter(m: SavedMatch, { by, value }: Filter) {
  if (by === 'all') return true;
  if (by === 'tournament') return nameKey(m.draft.tournament ?? '') === nameKey(value);
  const day = dayOf(startedAt(m.id));
  return by === 'day' ? day === value : day.startsWith(`${value}-`);
}

const empty = (name: string): PlayerStats => ({
  name, matches: 0, innings: 0, notOuts: 0, runs: 0, balls: 0, fours: 0, sixes: 0, best: 0, bestNotOut: false,
  bowled: 0, conceded: 0, wickets: 0, bestWickets: 0, bestRuns: 0,
});

function read(m: SavedMatch) {
  try {
    return summary(m).state;
  } catch {
    return null;
  }
}

export function playerStats(matches: SavedMatch[], links: Links): PlayerStats[] {
  const all = new Map<string, PlayerStats>();
  const of = (spelling: string) => {
    const name = currentName(spelling, links);
    const key = nameKey(name);
    let stats = all.get(key);
    if (!stats) all.set(key, (stats = empty(name)));
    return stats;
  };

  for (const m of matches) {
    const state = read(m);
    if (!state?.result) continue;
    // A common player is in both sides but played one match.
    const played = new Set([...state.squads.A, ...state.squads.B, m.draft.commonPlayer].filter(Boolean).map(of));
    for (const p of played) p.matches += 1;

    for (const inn of state.innings) {
      for (const [spelling, b] of Object.entries(inn.batters)) {
        const p = of(spelling);
        const notOut = b.status !== 'out';
        p.innings += 1;
        if (notOut) p.notOuts += 1;
        p.runs += b.runs;
        p.balls += b.balls;
        p.fours += b.fours;
        p.sixes += b.sixes;
        if (b.runs > p.best || (b.runs === p.best && notOut)) {
          p.best = b.runs;
          p.bestNotOut = notOut;
        }
      }
      for (const [spelling, f] of Object.entries(inn.bowlers)) {
        const p = of(spelling);
        if (p.bowled === 0 || f.wickets > p.bestWickets || (f.wickets === p.bestWickets && f.runs < p.bestRuns)) {
          p.bestWickets = f.wickets;
          p.bestRuns = f.runs;
        }
        p.bowled += f.balls;
        p.conceded += f.runs;
        p.wickets += f.wickets;
      }
    }
  }
  return [...all.values()].sort((a, b) => b.runs - a.runs || b.wickets - a.wickets || a.name.localeCompare(b.name));
}

const ratio = (top: number, bottom: number) => (bottom ? (top / bottom).toFixed(2) : '–');
export const battingAverage = (p: PlayerStats) => ratio(p.runs, p.innings - p.notOuts);
export const battingRate = (p: PlayerStats) => ratio(p.runs * 100, p.balls);
export const bowlingAverage = (p: PlayerStats) => ratio(p.conceded, p.wickets);
/** Runs for every six balls, so matches with different over lengths can be added up. */
export const economy = (p: PlayerStats) => ratio(p.conceded * 6, p.bowled);
