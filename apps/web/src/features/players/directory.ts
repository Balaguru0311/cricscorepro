// The player list: everyone in this scorer's own matches, under the name they go by now.
import type { SavedMatch } from '../../db/matches';
import { currentName, nameKey, type Links } from './names';

/** Every spelling used in a match, including late players. */
export function namesIn(m: SavedMatch): string[] {
  const late = m.events.flatMap((e) => (e.type === 'addPlayer' ? [e.player] : []));
  return [...m.draft.squads.A, ...m.draft.squads.B, m.draft.commonPlayer, ...late].filter(Boolean);
}

/** Matches another account started belong to their player list, not this one. */
export const ownMatches = (all: SavedMatch[]) => all.filter((m) => !m.guest);

export function peopleFrom(names: string[], links: Links): string[] {
  const people = new Map<string, string>();
  for (const name of names) {
    const now = currentName(name, links);
    people.set(nameKey(now), now);
  }
  return [...people.values()].sort((a, b) => a.localeCompare(b));
}
