import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { MatchEvent } from '@cricscore/engine';
import type { SavedMatch } from '../src/db/matches';
import { checkName, currentName, freeNames, looksAlike, mergeLinks, nameKey, relink, separate } from '../src/features/players/names';
import { dayOf, inFilter, playerStats } from '../src/features/players/stats';
import { awards, performances } from '../src/features/scoring/awards';
import { summary } from '../src/features/matches/summary';
import { newDraft } from '../src/features/setup/draft';

test('one name is one person, whatever the capitals and spaces', () => {
  assert.equal(nameKey('Ravi K'), nameKey('ravi.k'));
  assert.equal(checkName('RAVI k', ['Ravi K'], {}).same, 'Ravi K');
  assert.deepEqual(checkName('Ravee', ['Ravi', 'Kumar'], {}).alike, []);
  assert.deepEqual(checkName('Kumer', ['Kumar'], {}).alike, ['Kumar']);
  assert.equal(looksAlike('Ravi', 'Ravi K'), true);
  assert.equal(looksAlike('Ravi 2', 'Ravi 3'), false);
  assert.deepEqual(freeNames('Ravi', ['Ravi', 'Ravi 2'], {}), ['Ravi 3', 'Ravi 4']);
});

test('renaming, merging and separating keep one record per person', () => {
  let links = relink({}, 'Ravi', 'Ravi Kumar', 1);
  links = relink(links, 'Chinna', 'Ravi Kumar', 2);
  links = relink(links, 'Ravi Kumar', 'Ravi K', 3);
  for (const old of ['Ravi', 'Chinna', 'Ravi Kumar', 'ravi k']) assert.equal(currentName(old, links), 'Ravi K');
  links = separate(links, 'Chinna', 4);
  assert.equal(currentName('Chinna', links), 'Chinna');
  assert.equal(currentName('Ravi', links), 'Ravi K');
  assert.equal(currentName('Ravi', relink(links, 'Ravi K', 'Ravi', 5)), 'Ravi');
  assert.equal(currentName('a', mergeLinks({ a: { to: 'B', at: 1 } }, { a: { to: 'C', at: 2 } })), 'C');
});

const made = new Date(2026, 11, 30, 10).getTime();
function match(events: MatchEvent[], patch: Partial<SavedMatch['draft']> = {}): SavedMatch {
  const draft = newDraft();
  return {
    id: `${made.toString(36)}-abc`,
    updatedAt: 1,
    events,
    draft: {
      ...draft, id: `${made.toString(36)}-abc`, step: 'ready', teams: { A: 'Red', B: 'Blue' }, tournament: 'Cup',
      rules: { ...draft.rules, overs: 1 }, squads: { A: ['Ravi', 'Arun'], B: ['Mani', 'Siva'] },
      openers: { striker: 'Ravi', nonStriker: 'Arun', bowler: 'Mani', keeper: 'Siva' }, ...patch,
    },
  };
}
const ball = (runs: number): MatchEvent => ({ type: 'delivery', runs });
const finished = [4, 6, 0, 0, 0, 0].map(ball).concat(
  { type: 'openers', striker: 'Mani', nonStriker: 'Siva', bowler: 'Ravi', keeper: 'Arun' },
  [1, 0, 0, 0, 0, 0].map(ball),
);

test('statistics count finished matches and follow a renamed player', () => {
  const stats = playerStats([match(finished), match([ball(4)])], relink({}, 'Ravi', 'Ravi K', 1));
  const ravi = stats.find((p) => p.name === 'Ravi K')!;
  assert.deepEqual([ravi.matches, ravi.runs, ravi.balls, ravi.fours, ravi.sixes, ravi.notOuts, ravi.bowled, ravi.conceded], [1, 10, 6, 1, 1, 1, 6, 1]);
});

test('day, month and tournament filters pick the matches', () => {
  const m = match(finished);
  assert.equal(dayOf(made), '2026-12-30');
  assert.equal(inFilter(m, { by: 'day', value: '2026-12-30' }), true);
  assert.equal(inFilter(m, { by: 'day', value: '2026-12-29' }), false);
  assert.equal(inFilter(m, { by: 'month', value: '2026-12' }), true);
  assert.equal(inFilter(m, { by: 'tournament', value: 'CUP' }), true);
});

test('awards come only when the match is finished, and count fielding', () => {
  assert.equal(awards(summary(match([ball(4)])).state), null);
  const { state } = summary(match(finished));
  const found = awards(state)!;
  assert.deepEqual([found.batter?.name, found.player?.name], ['Ravi', 'Ravi']);
  assert.equal(found.bowler?.name, 'Ravi');
  const caught: MatchEvent = { type: 'delivery', runs: 0, wicket: { kind: 'caught', fielder: 'Siva' } };
  const out = summary(match([caught])).state;
  assert.equal(performances(out).find((p) => p.name === 'Siva')!.fielding, 1);
});
