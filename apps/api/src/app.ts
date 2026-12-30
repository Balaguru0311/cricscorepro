// The server's functions. The scoring rules stay on the phone: a free Worker has very little
// processor time per request, so the server only stores what the owner sends.
import type { Database, Env } from './d1';
import { verifyGoogleToken, type GetKeys } from './google';

const SESSION_DAYS = 90;
const MAX_BODY = 500_000;
const MAX_EVENTS = 4000;

interface User { id: string; name: string }
interface MatchRow { owner_id: string; setup: string; updated_at: number }

const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
const fail = (status: number, error: string) => reply({ error }, status);

const hex = (data: ArrayBuffer) => [...new Uint8Array(data)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const cookie = (value: string, maxAge: number) =>
  `session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const sessionToken = (request: Request) => /(?:^|;\s*)session=([a-f0-9]+)/.exec(request.headers.get('cookie') ?? '')?.[1];

async function currentUser(db: Database, request: Request): Promise<User | null> {
  const token = sessionToken(request);
  if (!token) return null;
  return db
    .prepare('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256(token), Date.now())
    .first<User>();
}

async function signIn(env: Env, request: Request, getKeys: GetKeys) {
  const { credential } = (await request.json()) as { credential?: unknown };
  const google = typeof credential === 'string' ? await verifyGoogleToken(credential, env.GOOGLE_CLIENT_ID, getKeys) : null;
  if (!google) return fail(401, 'Google sign-in could not be verified');

  await env.DB.prepare(
    'INSERT INTO users (id, google_sub, name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (google_sub) DO UPDATE SET name = excluded.name',
  )
    .bind(crypto.randomUUID(), google.sub, google.name, Date.now())
    .run();
  const user = await env.DB.prepare('SELECT id, name FROM users WHERE google_sub = ?').bind(google.sub).first<User>();

  const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), user!.id, Date.now() + maxAge * 1000)
    .run();
  return reply({ user: { name: user!.name } }, 200, { 'set-cookie': cookie(token, maxAge) });
}

async function save(db: Database, user: User, id: string, request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, 'Match is too large');
  const { draft, events, updatedAt } = JSON.parse(text) as { draft?: { id?: unknown }; events?: unknown; updatedAt?: unknown };
  if (!draft || draft.id !== id || typeof updatedAt !== 'number') return fail(400, 'Not a match');
  if (!Array.isArray(events) || events.length > MAX_EVENTS) return fail(400, 'Bad event list');

  const found = await db.prepare('SELECT owner_id, setup, updated_at FROM matches WHERE id = ?').bind(id).first<MatchRow>();
  if (found && found.owner_id !== user.id) return fail(403, 'This match belongs to someone else');
  if (found && found.updated_at > updatedAt) return reply({ stale: true }, 409);

  // Only rewrite from the first ball that differs, to stay well inside the daily write limit.
  const stored = await db.prepare('SELECT data FROM events WHERE match_id = ? ORDER BY seq').bind(id).all<{ data: string }>();
  const incoming = events.map((event) => JSON.stringify(event));
  let same = 0;
  while (same < stored.results.length && stored.results[same]!.data === incoming[same]) same += 1;

  const statements = [
    db
      .prepare(
        'INSERT INTO matches (id, owner_id, setup, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET setup = excluded.setup, updated_at = excluded.updated_at',
      )
      .bind(id, user.id, JSON.stringify(draft), updatedAt),
  ];
  if (same < stored.results.length) {
    statements.push(db.prepare('DELETE FROM events WHERE match_id = ? AND seq >= ?').bind(id, same));
  }
  if (same < incoming.length) {
    // One statement however many balls there are: the free plan limits statements per request.
    statements.push(
      db
        .prepare('INSERT INTO events (match_id, seq, data) SELECT ?, key + ?, value FROM json_each(?)')
        .bind(id, same, `[${incoming.slice(same).join(',')}]`),
    );
  }
  await db.batch(statements);
  return reply({ saved: true });
}

async function match(db: Database, user: User, id: string, method: string, request: Request) {
  if (method === 'PUT') return save(db, user, id, request);
  const found = await db.prepare('SELECT owner_id, setup, updated_at FROM matches WHERE id = ?').bind(id).first<MatchRow>();
  if (found && found.owner_id !== user.id) return fail(403, 'This match belongs to someone else');

  if (method === 'DELETE') {
    if (found) {
      await db.batch([
        db.prepare('DELETE FROM events WHERE match_id = ?').bind(id),
        db.prepare('DELETE FROM matches WHERE id = ?').bind(id),
      ]);
    }
    return reply({ deleted: true });
  }
  if (method !== 'GET' || !found) return fail(404, 'Not found');
  const rows = await db.prepare('SELECT data FROM events WHERE match_id = ? ORDER BY seq').bind(id).all<{ data: string }>();
  return reply({
    id,
    updatedAt: found.updated_at,
    draft: JSON.parse(found.setup) as unknown,
    events: rows.results.map((row) => JSON.parse(row.data) as unknown),
  });
}

export async function handle(request: Request, env: Env, getKeys: GetKeys): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method;
  // Changes are accepted only from the app's own pages.
  if (method !== 'GET' && request.headers.get('origin') !== url.origin) return fail(403, 'Wrong origin');

  try {
    if (pathname === '/api/config' && method === 'GET') return reply({ googleClientId: env.GOOGLE_CLIENT_ID });
    if (pathname === '/api/auth/google' && method === 'POST') return await signIn(env, request, getKeys);
    if (pathname === '/api/auth/signout' && method === 'POST') {
      const token = sessionToken(request);
      if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
      return reply({ user: null }, 200, { 'set-cookie': cookie('', 0) });
    }

    const user = await currentUser(env.DB, request);
    if (pathname === '/api/me' && method === 'GET') return reply({ user: user && { name: user.name } });
    if (!user) return fail(401, 'Sign in first');

    if (pathname === '/api/matches' && method === 'GET') {
      const list = await env.DB.prepare('SELECT id, updated_at AS updatedAt FROM matches WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 500')
        .bind(user.id)
        .all<{ id: string; updatedAt: number }>();
      return reply({ matches: list.results });
    }
    const id = /^\/api\/matches\/([a-z0-9-]{3,40})$/.exec(pathname)?.[1];
    if (id) return await match(env.DB, user, id, method, request);
    return fail(404, 'Not found');
  } catch (error) {
    if (error instanceof SyntaxError) return fail(400, 'Not valid JSON');
    console.error(error);
    return fail(500, 'Something went wrong');
  }
}
