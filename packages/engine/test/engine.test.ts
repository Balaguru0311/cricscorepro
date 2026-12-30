import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay, RuleError } from '../src/engine';
import type { Delivery, MatchEvent, MatchRules, MatchSetup } from '../src/types';

const rules: MatchRules = {
  overs: 2, ballsPerOver: 6, wideExtraRuns: false, noBallRuns: 1, freeHit: true,
  maxOversPerBowler: 1, byes: true, legByes: true, lbw: false, hitWicket: true, overthrows: false,
};
const match = (over: Partial<MatchRules> = {}, extra: Partial<MatchSetup> = {}): MatchSetup => ({
  rules: { ...rules, ...over },
  squads: { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'] },
  battingFirst: 'A',
  ...extra,
});
const open: MatchEvent = { type: 'openers', striker: 'a1', nonStriker: 'a2', bowler: 'b1', keeper: 'b2' };
const ball = (runs = 0, more: Partial<Delivery> = {}): Delivery => ({ type: 'delivery', runs, ...more });
const innings = (s: MatchSetup, ...events: MatchEvent[]) => replay(s, [open, ...events]).innings[0]!;
const rejects = (s: MatchSetup, message: RegExp, ...events: MatchEvent[]) =>
  assert.throws(() => replay(s, [open, ...events]), (e: unknown) => e instanceof RuleError && message.test(e.message));

test('turf wide adds 1 run and no ball', () => {
  const i = innings(match(), ball(0, { extra: 'wide' }));
  assert.deepEqual([i.runs, i.legalBalls, i.batters.a1!.balls, i.bowlers.b1!.runs], [1, 0, 0, 1]);
});
test('turf wide refuses extra runs and run out', () => {
  rejects(match(), /off for this match/, ball(2, { extra: 'wide' }));
  rejects(match(), /only stumped or hit wicket/, ball(0, { extra: 'wide', wicket: { kind: 'runOut', fielder: 'b3' } }));
});
test('WD+W stumping credits the bowler', () => {
  const i = innings(match(), ball(0, { extra: 'wide', wicket: { kind: 'stumped' } }));
  assert.equal(i.batters.a1!.dismissal, 'st b2 b b1');
  assert.deepEqual([i.runs, i.wickets, i.legalBalls, i.bowlers.b1!.wickets], [1, 1, 0, 1]);
});
test('ground wide takes extra runs and swaps strike on odd runs', () => {
  const i = innings(match({ wideExtraRuns: true }), ball(1, { extra: 'wide' }));
  assert.deepEqual([i.runs, i.extras.wide, i.striker], [2, 2, 'a2']);
});
test('a wicket ball counts as a ball faced', () => {
  assert.equal(innings(match(), ball(0, { wicket: { kind: 'bowled' } })).batters.a1!.balls, 1);
});
test('run out keeps completed runs and is not the bowler wicket', () => {
  const i = innings(match(), ball(1, { wicket: { kind: 'runOut', out: 'a1', fielder: 'b3' } }));
  assert.deepEqual([i.runs, i.batters.a1!.runs, i.bowlers.b1!.wickets, i.striker], [1, 1, 0, 'a2']);
  assert.equal(i.batters.a1!.dismissal, 'run out (b3)');
});
test('free hit survives a wide and blocks stumping and bowled', () => {
  const nb = ball(0, { extra: 'noBall' });
  const wd = ball(0, { extra: 'wide' });
  assert.equal(innings(match(), nb, wd).freeHit, true);
  assert.equal(innings(match(), nb, ball()).freeHit, false);
  rejects(match(), /free hit/, nb, ball(0, { wicket: { kind: 'bowled' } }));
  rejects(match(), /free hit/, nb, ball(0, { extra: 'wide', wicket: { kind: 'stumped' } }));
});
test('no free hit when the rule is off', () => {
  assert.equal(innings(match({ freeHit: false }), ball(0, { extra: 'noBall' })).freeHit, false);
});
test('byes on a no-ball are not charged to the bowler', () => {
  const i = innings(match(), ball(2, { extra: 'noBall', noBallRunsAs: 'bye' }));
  assert.deepEqual([i.runs, i.bowlers.b1!.runs, i.batters.a1!.runs, i.extras.bye], [3, 1, 0, 2]);
});
test('over end changes strike and needs a different bowler', () => {
  const over = Array.from({ length: 6 }, () => ball());
  const i = innings(match(), ...over);
  assert.deepEqual([i.striker, i.bowler], ['a2', null]);
  rejects(match(), /bowled the last over/, ...over, { type: 'bowler', player: 'b1' });
  rejects(match(), /Choose a bowler/, ...over, ball());
});
test('bowler over limit is enforced', () => {
  const over = Array.from({ length: 6 }, () => ball());
  rejects(match({ overs: 3 }), /no overs left/, ...over, { type: 'bowler', player: 'b3' }, ...over,
    { type: 'bowler', player: 'b1' });
});
test('innings ends when no partner is left', () => {
  const i = innings(match(), ball(0, { wicket: { kind: 'bowled' } }), { type: 'batterIn', player: 'a3' },
    ball(0, { wicket: { kind: 'bowled' } }));
  assert.deepEqual([i.wickets, i.complete], [2, true]);
});
test('common player cannot bat and bowl at the same time', () => {
  const s = match({}, { commonPlayer: 'c' });
  assert.throws(() => replay(s, [{ ...open, striker: 'c', bowler: 'c' } as MatchEvent]), /batting and cannot bowl/);
  const events: MatchEvent[] = [
    { type: 'openers', striker: 'a1', nonStriker: 'a2', bowler: 'c' },
    ball(0, { wicket: { kind: 'bowled' } }),
    { type: 'batterIn', player: 'c' },
  ];
  assert.equal(replay(s, events).innings[0]!.bowler, null);
});
test('chase, result and undo', () => {
  const events: MatchEvent[] = [
    open, ball(1), ball(0, { wicket: { kind: 'bowled' } }), { type: 'batterIn', player: 'a3' },
    ball(0, { wicket: { kind: 'bowled' } }),
    { type: 'openers', striker: 'b1', nonStriker: 'b2', bowler: 'a1' }, ball(4),
  ];
  assert.equal(replay(match(), events).result, 'Team B won by 2 wickets');
  const undone = replay(match(), events.slice(0, -1));
  assert.deepEqual([undone.result, undone.innings[1]!.runs], [null, 0]);
});

test('overthrows add to the batter, and a boundary throw keeps the ends from the runs run', () => {
  const setup = { battingFirst: 'A' as const, squads: { A: ['a', 'b'], B: ['x', 'y'] }, rules: { overs: 2, ballsPerOver: 6, wideExtraRuns: false, noBallRuns: 1, freeHit: false, maxOversPerBowler: null, byes: false, legByes: false, lbw: false, hitWicket: true, overthrows: true } };
  const open = { type: 'openers' as const, striker: 'a', nonStriker: 'b', bowler: 'x', keeper: 'y' };
  const boundary = replay(setup, [open, { type: 'delivery', runs: 5, overthrow: 4 }]).innings[0]!;
  assert.equal(boundary.batters['a']!.runs, 5);
  assert.equal(boundary.striker, 'b');
  assert.equal(boundary.overs[0]!.balls[0], '5OT');
  const two = replay(setup, [open, { type: 'delivery', runs: 6, overthrow: 4 }]).innings[0]!;
  assert.equal(two.striker, 'a');
  assert.equal(two.batters['a']!.sixes, 0);
  assert.throws(() => replay({ ...setup, rules: { ...setup.rules, overthrows: false } }, [open, { type: 'delivery', runs: 2, overthrow: 1 }]), /off for this match/);
});

test('each batter keeps a ball-by-ball list that matches runs and balls', () => {
  const setup = { battingFirst: 'A' as const, squads: { A: ['a', 'b', 'c'], B: ['x', 'y'] }, rules: { overs: 2, ballsPerOver: 6, wideExtraRuns: false, noBallRuns: 1, freeHit: false, maxOversPerBowler: null, byes: false, legByes: false, lbw: false, hitWicket: true, overthrows: true } };
  const s = replay(setup, [
    { type: 'openers', striker: 'a', nonStriker: 'b', bowler: 'x', keeper: 'y' },
    { type: 'delivery', runs: 4 },
    { type: 'delivery', runs: 0, extra: 'noBall' },
    { type: 'delivery', runs: 2, extra: 'noBall' },
    { type: 'delivery', runs: 6, overthrow: 4 },
    { type: 'delivery', runs: 0, extra: 'wide', wicket: { kind: 'stumped' } },
  ]);
  const a = s.innings[0]!.batters['a']!;
  assert.deepEqual(a.faced, ['4', 'NB', '2NB', '6OT', 'WD+W']);
  assert.equal(a.runs, 12);
  assert.equal(a.balls, 4);
});
