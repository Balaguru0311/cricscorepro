// Runs the server against a real SQLite database in memory, with a made-up "Google" key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { handle } from '../src/app';
import type { Database, Env, Statement } from '../src/d1';

function database(): Database {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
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
interface Saved { user: { name: string }; events: { runs: number }[]; matches: unknown[] }

async function setup() {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  );
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
  const env: Env = { DB: database(), GOOGLE_CLIENT_ID: 'app-id' };
  const token = async (claims: object) => {
    const head = `${encode({ alg: 'RS256', kid: 'k1' })}.${encode({ iss: 'https://accounts.google.com', aud: 'app-id', exp: Date.now() / 1000 + 600, ...claims })}`;
    return `${head}.${encode(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(head)))}`;
  };
  const call = async (method: string, path: string, body?: unknown, cookie = '', origin = 'https://app.test') => {
    const response = await handle(
      new Request(`https://app.test${path}`, { method, headers: { origin, cookie }, body: body ? JSON.stringify(body) : undefined }),
      env, async () => [jwk],
    );
    return { status: response.status, data: (await response.json()) as Saved, cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '' };
  };
  const signIn = async (sub: string) => (await call('POST', '/api/auth/google', { credential: await token({ sub, name: sub }) })).cookie;
  return { call, signIn, token };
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
