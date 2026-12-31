// Runs the server against a real SQLite database in memory, with a made-up "Google" key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { handle } from '../src/app';
import type { Database, Env, Statement } from '../src/d1';

function database(): Database {
  const db = new DatabaseSync(':memory:');
  for (const file of ['0001_init.sql', '0002_live_and_handover.sql', '0003_one_scoring_phone.sql', '0004_player_links.sql']) {
    db.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const statement = (sql: string, values: SQLInputValue[] = []): Statement => ({
    bind: (...next) => statement(sql, next as SQLInputValue[]),
    first: async <T>() => (db.prepare(sql).get(...values) as T) ?? null,
    all: async <T>() => ({ results: db.prepare(sql).all(...values) as T[] }),
    run: async () => db.prepare(sql).run(...values),
  });
  return { prepare: (sql) => statement(sql), batch: async (list) => { for (const s of list) await s.run(); } };
}

const encode = (data: object | ArrayBuffer) =>
  Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : JSON.stringify(data)).toString('base64url');

// Whatever fields the server sends back in these tests.
interface Saved {
  user: { name: string };
  events: { runs: number }[];
  matches: unknown[];
  draft: { notes?: string };
  code: string;
  guest?: boolean;
}

async function setup() {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  );
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
  // Records what would be sent to viewers.
  const sent: string[] = [];
  const rooms: Env['ROOMS'] = {
    idFromName: (name) => name,
    get: () => ({ fetch: async (_input, init) => { sent.push(String(init?.body)); return new Response('ok'); } }),
  };
  const env: Env = { DB: database(), GOOGLE_CLIENT_ID: 'app-id', ROOMS: rooms };
  const token = async (claims: object) => {
    const head = `${encode({ alg: 'RS256', kid: 'k1' })}.${encode({ iss: 'https://accounts.google.com', aud: 'app-id', exp: Date.now() / 1000 + 600, ...claims })}`;
    return `${head}.${encode(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head)))}`;
  };
  const call = async (method: string, path: string, body?: unknown, cookie = '', origin = 'https://app.test', device = 'phone-1') => {
    const response = await handle(
      new Request(`https://app.test${path}`, { method, headers: { origin, cookie, 'x-device': device }, body: body ? JSON.stringify(body) : undefined }),
      env, async () => [jwk],
    );
    return { status: response.status, data: (await response.json()) as Saved, cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '' };
  };
  const signIn = async (sub: string) => (await call('POST', '/api/auth/google', { credential: await token({ sub, name: sub }) })).cookie;
  return { call, signIn, token, sent };
}

const match = (updatedAt: number, runs: number[]) => ({
  draft: { id: 'abc-1', teams: { A: 'Red', B: 'Blue' } }, updatedAt, events: runs.map((r) => ({ type: 'delivery', runs: r })),
});

test('sign-in needs a token meant for this app and still in date', async () => {
  const { call, token } = await setup();
  for (const claims of [{ sub: 'x', aud: 'other' }, { sub: 'x', exp: 1 }, { sub: 'x', iss: 'evil' }]) {
    assert.equal((await call('POST', '/api/auth/google', { credential: await token(claims) })).status, 401);
  }
  const forged = (await token({ sub: 'x' })).slice(0, -6) + 'AAAAAA';
  assert.equal((await call('POST', '/api/auth/google', { credential: forged })).status, 401);
});

test('a match is saved, changed by undo and read back', async () => {
  const { call, signIn } = await setup();
  const me = await signIn('bala');
  assert.equal((await call('GET', '/api/me', undefined, me)).data.user.name, 'bala');
  assert.equal((await call('PUT', '/api/matches/abc-1', match(1, [1, 4, 6]), me)).status, 200);
  assert.equal((await call('PUT', '/api/matches/abc-1', match(2, [1, 2]), me)).status, 200);
  const saved = (await call('GET', '/api/matches/abc-1', undefined, me)).data;
  assert.deepEqual(saved.events.map((e) => e.runs), [1, 2]);
  assert.equal((await call('GET', '/api/matches', undefined, me)).data.matches.length, 1);
  assert.equal((await call('PUT', '/api/matches/abc-1', match(1, [6]), me)).status, 409);
  await call('DELETE', '/api/matches/abc-1', undefined, me);
  assert.equal((await call('GET', '/api/matches/abc-1', undefined, me)).status, 404);
});

test('only the owner can touch a match, and only from the app', async () => {
  const { call, signIn } = await setup();
  const me = await signIn('bala');
  const other = await signIn('other');
  await call('PUT', '/api/matches/abc-1', match(1, [1]), me);
  assert.equal((await call('GET', '/api/matches/abc-1', undefined, other)).status, 403);
  assert.equal((await call('PUT', '/api/matches/abc-1', match(5, [6]), other)).status, 403);
  assert.equal((await call('PUT', '/api/matches/abc-1', match(5, [6]))).status, 401);
  assert.equal((await call('PUT', '/api/matches/abc-1', match(5, [6]), me, 'https://evil.test')).status, 403);
  await call('POST', '/api/auth/signout', {}, me);
  assert.equal((await call('GET', '/api/matches', undefined, me)).status, 401);
});

const shared = (updatedAt: number, runs: number[], extra: { isPublic?: boolean; result?: string } = {}) => {
  const m = match(updatedAt, runs);
  return {
    ...m,
    draft: { ...m.draft, notes: 'private note', isPublic: extra.isPublic },
    summary: { teams: ['Red', 'Blue'], scores: ['Red 5/0 (0.2)'], result: extra.result ?? null, venue: 'Turf', secret: 'x' },
  };
};

test('anyone can see a public match, without the notes, until it is made private', async () => {
  const { call, signIn, sent } = await setup();
  const me = await signIn('bala');
  await call('PUT', '/api/matches/abc-1', shared(1, [1, 4]), me);
  const live = (await call('GET', '/api/public/matches?status=live')).data.matches;
  assert.equal(live.length, 1);
  assert.equal(JSON.stringify(live).includes('secret'), false);
  const seen = await call('GET', '/api/public/matches/abc-1');
  assert.equal(seen.data.draft.notes, undefined);
  assert.equal(seen.data.events.length, 2);
  assert.equal(sent.at(-1)!.includes('private note'), false);

  await call('PUT', '/api/matches/abc-1', shared(2, [1, 4], { result: 'Red won' }), me);
  assert.equal((await call('GET', '/api/public/matches?status=live')).data.matches.length, 0);
  assert.equal((await call('GET', '/api/public/matches?status=done')).data.matches.length, 1);

  await call('PUT', '/api/matches/abc-1', shared(3, [1, 4], { isPublic: false }), me);
  assert.equal((await call('GET', '/api/public/matches/abc-1')).status, 404);
  assert.equal(sent.at(-1), '{"gone":true}');
});

test('a finished match saved before step 7 shows in Results once sent again', async () => {
  const { call, signIn } = await setup();
  const me = await signIn('bala');
  await call('PUT', '/api/matches/abc-1', match(1, [1]), me); // as the old app sent it
  await call('PUT', '/api/matches/abc-1', shared(1, [1], { result: 'Red won' }), me);
  assert.equal((await call('GET', '/api/public/matches?status=done')).data.matches.length, 1);
});

test('scoring can be handed to another person and taken back, one code once', async () => {
  const { call, signIn } = await setup();
  const owner = await signIn('bala');
  const friend = await signIn('friend');
  const third = await signIn('third');
  await call('PUT', '/api/matches/abc-1', shared(1, [1]), owner);
  assert.equal((await call('POST', '/api/matches/abc-1/handover', {}, third)).status, 403);
  const { code } = (await call('POST', '/api/matches/abc-1/handover', {}, owner)).data;
  assert.equal((await call('POST', '/api/handover', { code: code.toLowerCase() }, friend)).data.events.length, 1);
  assert.equal((await call('POST', '/api/handover', { code }, third)).status, 404);

  assert.equal((await call('PUT', '/api/matches/abc-1', shared(2, [1, 2]), friend)).status, 200);
  assert.equal((await call('PUT', '/api/matches/abc-1', shared(9, [6]), owner)).status, 403);
  assert.equal((await call('DELETE', '/api/matches/abc-1', undefined, friend)).status, 403);
  assert.equal((await call('GET', '/api/matches', undefined, friend)).data.matches.length, 1);

  assert.equal((await call('POST', '/api/matches/abc-1/handover', {}, owner)).status, 403);
  const back = (await call('POST', '/api/matches/abc-1/handover', {}, friend)).data.code;
  await call('POST', '/api/handover', { code: back }, owner);
  assert.equal((await call('PUT', '/api/matches/abc-1', shared(3, [1, 2, 4]), owner)).status, 200);
});

test('only one phone scores, even on the same account, and a code is needed to move', async () => {
  const { call, signIn } = await setup();
  const me = await signIn('bala');
  const on = (device: string, method: string, path: string, body?: unknown) => call(method, path, body, me, undefined, device);
  const code = '/api/matches/abc-1/handover';
  await on('old', 'PUT', '/api/matches/abc-1', shared(1, [1]));
  assert.equal((await on('new', 'PUT', '/api/matches/abc-1', shared(2, [1, 2]))).status, 403);
  const first = (await on('old', 'POST', code, {})).data.code;
  await on('new', 'POST', '/api/handover', { code: first });
  // The old phone can neither score, nor make or cancel a code.
  assert.equal((await on('old', 'PUT', '/api/matches/abc-1', shared(3, [1, 4]))).status, 403);
  assert.equal((await on('old', 'POST', code, {})).status, 403);
  assert.equal((await on('old', 'DELETE', code)).status, 403);
  assert.equal((await on('new', 'PUT', '/api/matches/abc-1', shared(4, [1, 6]))).status, 200);
  // A code from the scoring phone moves it back.
  const second = (await on('new', 'POST', code, {})).data.code;
  await on('old', 'POST', '/api/handover', { code: second });
  assert.equal((await on('old', 'PUT', '/api/matches/abc-1', shared(5, [1, 6, 1]))).status, 200);
  // A cancelled code no longer works.
  const third = (await on('old', 'POST', code, {})).data.code;
  await on('old', 'DELETE', code);
  assert.equal((await on('new', 'POST', '/api/handover', { code: third })).status, 404);
});

test('player name changes are kept per account, and a taken-over match is marked as a guest', async () => {
  const { call, signIn } = await setup();
  const me = await signIn('bala');
  const friend = await signIn('friend');
  await call('PUT', '/api/players', { links: { ravi: { to: 'Ravi K', at: 1 } } }, me);
  assert.deepEqual((await call('GET', '/api/players', undefined, me)).data, { links: { ravi: { to: 'Ravi K', at: 1 } } });
  assert.deepEqual((await call('GET', '/api/players', undefined, friend)).data, { links: {} });
  assert.equal((await call('GET', '/api/players')).status, 401);
  await call('PUT', '/api/matches/abc-1', shared(1, [1]), me);
  const { code } = (await call('POST', '/api/matches/abc-1/handover', {}, me)).data;
  assert.equal((await call('POST', '/api/handover', { code }, friend)).data.guest, true);
});
