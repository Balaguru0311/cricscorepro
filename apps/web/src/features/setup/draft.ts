// Everything the setup screens collect, and the checks on it. No React here, so it can be tested.
import { replay, RuleError, type MatchEvent, type MatchRules, type MatchSetup, type Side } from '@cricscore/engine';
import { nameKey } from '../players/names';

export const MAX_SQUAD = 15;
export const MAX_OVERS = 50;

export interface Openers { striker: string; nonStriker: string; bowler: string; keeper: string }

export interface Draft {
  /** Given when the match starts; names it in History. */
  id: string;
  step: 'details' | 'squads' | 'openers' | 'ready';
  teams: Record<Side, string>;
  tossWinner: Side;
  tossDecision: 'bat' | 'bowl';
  venue: string;
  notes: string;
  rules: MatchRules;
  squads: Record<Side, string[]>;
  commonPlayer: string;
  openers: Openers;
  /** False hides the match from other people. Missing means shown. */
  isPublic?: boolean;
  tournament?: string;
}

export const emptyOpeners: Openers = { striker: '', nonStriker: '', bowler: '', keeper: '' };

export function newDraft(): Draft {
  return {
    id: '',
    step: 'details',
    teams: { A: '', B: '' },
    tossWinner: 'A',
    tossDecision: 'bat',
    venue: '',
    notes: '',
    rules: {
      overs: 5, ballsPerOver: 6, wideExtraRuns: false, noBallRuns: 1, freeHit: false,
      maxOversPerBowler: null, byes: false, legByes: false, lbw: false, hitWicket: true,
      overthrows: false,
    },
    squads: { A: [], B: [] },
    commonPlayer: '',
    openers: emptyOpeners,
  };
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The first part of an id is the time it was made. */
export const startedAt = (id: string) => parseInt(id, 36);

export const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');
export const sameName = (a: string, b: string) => nameKey(cleanName(a)) === nameKey(cleanName(b));
export const otherSide = (side: Side): Side => (side === 'A' ? 'B' : 'A');

export const battingFirst = (d: Draft): Side => (d.tossDecision === 'bat' ? d.tossWinner : otherSide(d.tossWinner));

/** The squad plus the common player, who plays for both sides. */
export const playersFor = (d: Draft, side: Side) =>
  d.commonPlayer ? [...d.squads[side], d.commonPlayer] : d.squads[side];

export function detailsError(d: Draft): string | null {
  if (!cleanName(d.teams.A) || !cleanName(d.teams.B)) return 'Enter names for both teams.';
  if (sameName(d.teams.A, d.teams.B)) return 'Enter two different team names.';
  const { overs, maxOversPerBowler: max, noBallRuns } = d.rules;
  if (!Number.isInteger(overs) || overs < 1 || overs > MAX_OVERS) return `Overs must be from 1 to ${MAX_OVERS}.`;
  if (max !== null && (!Number.isInteger(max) || max < 1 || max > overs)) {
    return `Overs per bowler must be from 1 to ${overs}, or empty for no limit.`;
  }
  if (!Number.isInteger(noBallRuns) || noBallRuns < 0) return 'No-ball runs must be 0 or more.';
  return null;
}

/** Adds a player to one side. Returns the new draft, or a message saying why not. */
export function addPlayer(d: Draft, side: Side, raw: string): Draft | string {
  const name = cleanName(raw);
  if (!name) return 'Enter a player name.';
  const taken = [...d.squads.A, ...d.squads.B].find((p) => sameName(p, name));
  if (taken) return `${taken} is already in a team.`;
  if (d.commonPlayer && sameName(d.commonPlayer, name)) return `${d.commonPlayer} is the common player.`;
  if (d.squads[side].length >= MAX_SQUAD) return `A team can have ${MAX_SQUAD} players at most.`;
  return { ...d, squads: { ...d.squads, [side]: [...d.squads[side], name] }, openers: emptyOpeners };
}

export function removePlayer(d: Draft, side: Side, name: string): Draft {
  const squad = d.squads[side].filter((p) => p !== name);
  return { ...d, squads: { ...d.squads, [side]: squad }, openers: emptyOpeners };
}

/** Fixes a player's name, in a squad or as the common player. */
export function renamePlayer(d: Draft, from: string, raw: string): Draft | string {
  const name = cleanName(raw);
  if (!name) return 'Enter a player name.';
  const all = [...d.squads.A, ...d.squads.B, d.commonPlayer];
  if (all.some((p) => p !== from && sameName(p, name))) return `${name} is already playing.`;
  const swap = (p: string) => (p === from ? name : p);
  return {
    ...d,
    squads: { A: d.squads.A.map(swap), B: d.squads.B.map(swap) },
    commonPlayer: swap(d.commonPlayer),
    openers: emptyOpeners,
  };
}

/** Swaps a player across to the other team. */
export function movePlayer(d: Draft, from: Side, name: string): Draft | string {
  const to = otherSide(from);
  if (d.squads[to].length >= MAX_SQUAD) return `${d.teams[to]} already has ${MAX_SQUAD} players.`;
  const squads = { ...d.squads, [from]: d.squads[from].filter((p) => p !== name), [to]: [...d.squads[to], name] };
  return { ...d, squads, openers: emptyOpeners };
}

/** The common player belongs to neither squad list, so take the name out of both. */
export function setCommonPlayer(d: Draft, raw: string): Draft {
  const name = cleanName(raw);
  const without = (side: Side) => d.squads[side].filter((p) => !sameName(p, name));
  return { ...d, commonPlayer: name, squads: { A: without('A'), B: without('B') }, openers: emptyOpeners };
}

export function squadError(d: Draft): string | null {
  for (const side of ['A', 'B'] as const) {
    const count = playersFor(d, side).length;
    if (count < 2) return `${d.teams[side]} needs at least 2 players.`;
    const max = d.rules.maxOversPerBowler;
    if (max !== null && count * max < d.rules.overs) {
      return `${d.teams[side]} cannot bowl ${d.rules.overs} overs: ${count} players with ${max} each.`;
    }
  }
  return null;
}

export const toMatchSetup = (d: Draft): MatchSetup => ({
  rules: d.rules,
  squads: d.squads,
  commonPlayer: d.commonPlayer || undefined,
  battingFirst: battingFirst(d),
});

export const openersEvent = (d: Draft): MatchEvent => ({ type: 'openers', ...d.openers });

/** The engine decides whether the openers are allowed, so the rules live in one place. */
export function openersError(d: Draft): string | null {
  const { striker, nonStriker, bowler, keeper } = d.openers;
  if (!striker || !nonStriker || !bowler || !keeper) return 'Choose all four players.';
  try {
    replay(toMatchSetup(d), [openersEvent(d)]);
    return null;
  } catch (error) {
    if (error instanceof RuleError) return error.message;
    throw error;
  }
}
