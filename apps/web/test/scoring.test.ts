import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replay, type MatchEvent, type MatchSetup } from '@cricscore/engine';
import { chase, nextNeed, oversText, refusal, withTeamNames } from '../src/features/scoring/model';
import { summary } from '../src/features/matches/summary';
import { planSync } from '../src/online/plan';
import { liveAddress } from '../src/features/live/publicApi';
import { newDraft } from '../src/features/setup/draft';

const setup: MatchSetup = {
  rules: { ...newDraft().rules, overs: 1 },
  squads: { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'] },
  battingFirst: 'A',
};
const open: MatchEvent = { type: 'openers', striker: 'a1', nonStriker: 'a2', bowler: 'b1', keeper: 'b2' };
const ball = (runs: number): MatchEvent => ({ type: 'delivery', runs });

test('a whole short match asks for the right thing at each point', () => {
  const events: MatchEvent[] = [open];
  const state = () => replay(setup, events);
  assert.equal(nextNeed(state()), 'ball');
  events.push({ type: 'delivery', runs: 0, wicket: { kind: 'bowled' } });
  assert.equal(nextNeed(state()), 'batter');
  events.push({ type: 'batterIn', player: 'a3' }, ball(4), ball(0), ball(0), ball(0), ball(0));
  assert.equal(nextNeed(state()), 'secondInnings');
  assert.equal(chase(state(), 6)!.target, 5);
  events.push({ type: 'openers', striker: 'b1', nonStriker: 'b2', bowler: 'a1', keeper: 'a2' }, ball(6));
  assert.equal(nextNeed(state()), 'result');
  assert.equal(withTeamNames(state().result!, { A: 'Rangers', B: 'Rockers' }), 'Rockers won by 2 wickets');
});
test('a refused event comes back as a reason', () => {
  const state = replay(setup, [open]);
  assert.match(refusal(setup, state, { type: 'bowler', player: 'b2' })!, /keeping wicket/);
  assert.equal(refusal(setup, state, ball(1)), null);
});
test('balls are shown as overs', () => {
  assert.equal(oversText(13, 6), '2.1');
});
test('a saved match is summarised from its events', () => {
  const draft = {
    ...newDraft(),
    teams: { A: 'Rangers', B: 'Rockers' },
    squads: { A: ['a1', 'a2'], B: ['b1', 'b2'] },
    openers: { striker: 'a1', nonStriker: 'a2', bowler: 'b1', keeper: 'b2' },
  };
  const s = summary({ id: '1', updatedAt: 0, draft, events: [ball(4)] });
  assert.deepEqual(s.scores, ['Rangers 4/0 (0.1)']);
  assert.equal(s.result, null);
});
test('sync sends changes and fetches only what is safe to replace', () => {
  const plan = planSync(
    [{ id: 'a', updatedAt: 2, syncedAt: 1 }, { id: 'b', updatedAt: 1, syncedAt: 1 }, { id: 'c', updatedAt: 1, syncedAt: 1 }],
    [{ id: 'b', updatedAt: 9 }, { id: 'c', updatedAt: 9 }, { id: 'd', updatedAt: 1 }, { id: 'e', updatedAt: 1 }],
    ['e'],
    'c',
  );
  assert.deepEqual(plan, { upload: ['a'], download: ['b', 'd'] });
});

test('the live address follows the page address', () => {
  assert.equal(liveAddress('abc', { protocol: 'https:', host: 'x.dev' }), 'wss://x.dev/api/public/matches/abc/live');
  assert.equal(liveAddress('abc', { protocol: 'http:', host: 'localhost:5173' }), 'ws://localhost:5173/api/public/matches/abc/live');
});
