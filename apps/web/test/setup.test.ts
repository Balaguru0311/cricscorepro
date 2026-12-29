import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addPlayer, battingFirst, detailsError, movePlayer, newDraft, openersError, renamePlayer, setCommonPlayer, squadError, type Draft,
} from '../src/features/setup/draft';

const match = (): Draft => ({
  ...newDraft(),
  teams: { A: 'Rangers', B: 'Rockers' },
  squads: { A: ['Amul', 'Arun'], B: ['Maari', 'Niresh'] },
  openers: { striker: 'Amul', nonStriker: 'Arun', bowler: 'Maari', keeper: 'Niresh' },
});

test('team names are required and must differ', () => {
  assert.match(detailsError(newDraft())!, /both teams/);
  assert.match(detailsError({ ...match(), teams: { A: 'Rangers', B: ' rangers ' } })!, /different/);
  assert.equal(detailsError(match()), null);
});
test('toss decides who bats first', () => {
  assert.equal(battingFirst({ ...match(), tossWinner: 'B', tossDecision: 'bowl' }), 'A');
});
test('a player cannot be added twice', () => {
  assert.match(addPlayer(match(), 'B', ' AMUL ') as string, /already in a team/);
});
test('common player leaves both squad lists and counts for both', () => {
  const d = setCommonPlayer(match(), 'amul');
  assert.deepEqual(d.squads.A, ['Arun']);
  assert.equal(squadError(d), null);
});
test('each side needs enough players and bowlers', () => {
  assert.match(squadError({ ...match(), squads: { A: ['Amul'], B: ['Maari', 'Niresh'] } })!, /at least 2/);
  const d = match();
  assert.match(squadError({ ...d, rules: { ...d.rules, maxOversPerBowler: 1 } })!, /cannot bowl 5 overs/);
});
test('openers are checked by the engine', () => {
  const d = match();
  assert.equal(openersError(d), null);
  assert.match(openersError({ ...d, openers: { ...d.openers, keeper: 'Maari' } })!, /cannot keep/);
});
test('a player can be swapped to the other team', () => {
  const d = movePlayer(match(), 'A', 'Amul') as Draft;
  assert.deepEqual(d.squads, { A: ['Arun'], B: ['Maari', 'Niresh', 'Amul'] });
  assert.equal(d.openers.striker, '');
});
test('a name can be corrected but not duplicated', () => {
  const d = renamePlayer(match(), 'Amul', ' Amal ') as Draft;
  assert.deepEqual(d.squads.A, ['Amal', 'Arun']);
  assert.match(renamePlayer(match(), 'Amul', 'maari') as string, /already playing/);
});
