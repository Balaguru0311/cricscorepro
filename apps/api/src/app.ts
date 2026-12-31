// The server's functions. The scoring rules stay on the phone: a free Worker has very little
// processor time per request, so the server only stores what the owner sends.
import type { Database, Env } from './d1';
import { verifyGoogleToken, type GetKeys } from './google';

const SESSION_DAYS = 90;
const MAX_BODY = 500_000;
const MAX_EVENTS = 4000;

interface User { id: string; name: string }
interface MatchRow {
  owner_id: string;
  scorer_id: string | null;
  scorer_device: string | null;
  setup: string;
  updated_at: number;
  is_public: number;
}

const COLUMNS = 'owner_id, scorer_id, scorer_device, setup, updated_at, is_public';
const LIVE_FOR = 3 * 60 * 60 * 1000; // a match nobody has touched for this long is not shown as live
const CODE_FOR = 10 * 60 * 1000;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // none that look alike

const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });
const fail = (status: number, error: string, code?: string) => reply({ error, code }, status);
const scorerOf = (row: MatchRow) => row.scorer_id ?? row.owner_id;
/** Each phone sends a random name for itself. */
const deviceOf = (request: Request) => request.headers.get('x-device')?.slice(0, 64) || null;
/** One account on one phone scores a match. Matches from before this have no phone until the next upload. */
const isScorer = (row: MatchRow, user: User, request: Request) =>
  scorerOf(row) === user.id && (!row.scorer_device || row.scorer_device === deviceOf(request));
const findMatch = (db: Database, id: string) =>
  db.prepare(`SELECT ${COLUMNS} FROM matches WHERE id = ?`).bind(id).first<MatchRow>();

/** Only known fields, with sensible lengths: this is shown to everyone. */
function cleanSummary(raw: unknown) {
  const s = (raw ?? {}) as { teams?: unknown; scores?: unknown; result?: unknown; venue?: unknown };
  const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 80) : '');
  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 2).map(text) : []);
  const teams = list(s.teams);
  if (teams.length !== 2) return null;
  return { teams, scores: list(s.scores), result: text(s.result) || null, venue: text(s.venue) };
}

async function readMatch(db: Database, id: string, row: MatchRow, forPublic: boolean) {
  const rows = await db.prepare('SELECT data FROM events WHERE match_id = ? ORDER BY seq').bind(id).all<{ data: string }>();
  const draft = JSON.parse(row.setup) as Record<string, unknown>;
  if (forPublic) delete draft.notes; // notes are for the scorer only
  return { id, updatedAt: row.updated_at, draft, events: rows.results.map((r) => JSON.parse(r.data) as unknown) };
}

/** Sends the new score to whoever is watching. Saving never fails because of this. */
async function tellViewers(env: Env, id: string, message: unknown) {
  try {
    await env.ROOMS.get(env.ROOMS.idFromName(id)).fetch('https://room/notify', { method: 'POST', body: JSON.stringify(message) });
  } catch (error) {
    console.error(error);
  }
}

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

async function save(env: Env, user: User, id: string, request: Request) {
  const db = env.DB;
  const text = await request.text();
  if (text.length > MAX_BODY) return fail(413, 'Match is too large');
  const { draft, events, updatedAt, summary } = JSON.parse(text) as {
    draft?: { id?: unknown; isPublic?: unknown; notes?: unknown };
    events?: unknown;
    updatedAt?: unknown;
    summary?: unknown;
  };
  if (!draft || draft.id !== id || typeof updatedAt !== 'number') return fail(400, 'Not a match');
  if (!Array.isArray(events) || events.length > MAX_EVENTS) return fail(400, 'Bad event list');

  const found = await findMatch(db, id);
  if (found && !isScorer(found, user, request)) {
    return fail(403, 'Another phone is scoring this match', 'notScorer');
  }
  if (found && found.updated_at > updatedAt) return reply({ stale: true }, 409);

  // Only rewrite from the first ball that differs, to stay well inside the daily write limit.
  const stored = await db.prepare('SELECT data FROM events WHERE match_id = ? ORDER BY seq').bind(id).all<{ data: string }>();
  const incoming = events.map((event) => JSON.stringify(event));
  let same = 0;
  while (same < stored.results.length && stored.results[same]!.data === incoming[same]) same += 1;

  // A match counts as live only when play moves on, not when an old one is sent again.
  const played = !found || same < stored.results.length || same < incoming.length;
  const clean = cleanSummary(summary);
  const isPublic = draft.isPublic === false ? 0 : 1;
  const statements = [
    db
      .prepare(
        `INSERT INTO matches (id, owner_id, setup, updated_at, is_public, status, summary, seen_at, scorer_device)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET setup = excluded.setup, updated_at = excluded.updated_at, is_public = excluded.is_public,
         status = excluded.status, summary = COALESCE(excluded.summary, matches.summary),
         seen_at = MAX(excluded.seen_at, matches.seen_at),
         scorer_device = COALESCE(matches.scorer_device, excluded.scorer_device)`,
      )
      .bind(id, user.id, JSON.stringify(draft), updatedAt, isPublic, clean?.result ? 'done' : 'live', clean && JSON.stringify(clean), played ? Date.now() : 0, deviceOf(request)),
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

  const shown = { ...draft };
  delete shown.notes;
  await tellViewers(env, id, isPublic ? { id, updatedAt, draft: shown, events } : { gone: true });
  return reply({ saved: true });
}

async function match(env: Env, user: User, id: string, method: string, request: Request) {
  if (method === 'PUT') return save(env, user, id, request);
  const db = env.DB;
  const found = await findMatch(db, id);
  if (method === 'DELETE') {
    if (found && found.owner_id !== user.id) return fail(403, 'Only the person who started the match can delete it');
    if (found) {
      await db.batch([
        db.prepare('DELETE FROM events WHERE match_id = ?').bind(id),
        db.prepare('DELETE FROM matches WHERE id = ?').bind(id),
      ]);
      await tellViewers(env, id, { gone: true });
    }
    return reply({ deleted: true });
  }
  if (method !== 'GET' || !found) return fail(404, 'Not found');
  if (found.owner_id !== user.id && scorerOf(found) !== user.id) return fail(403, 'This match belongs to someone else');
  return reply({ ...(await readMatch(db, id, found, false)), guest: found.owner_id !== user.id });
}

/** Only the phone that is scoring may make a code, or cancel one that nobody has used. */
async function handover(env: Env, user: User, id: string, request: Request) {
  const found = await findMatch(env.DB, id);
  if (!found) return fail(404, 'Save the match online first');
  if (request.method === 'GET') return reply({ here: isScorer(found, user, request) });
  if (!isScorer(found, user, request)) return fail(403, 'Another phone is scoring this match', 'notScorer');
  const code =
    request.method === 'DELETE'
      ? null
      : [...crypto.getRandomValues(new Uint8Array(6))].map((n) => CODE_LETTERS[n % 32]).join('');
  await env.DB.prepare('UPDATE matches SET handover_code = ?, handover_expires = ? WHERE id = ?')
    .bind(code, code && Date.now() + CODE_FOR, id)
    .run();
  return reply({ code });
}

async function claim(env: Env, user: User, request: Request) {
  const { code } = (await request.json()) as { code?: unknown };
  if (typeof code !== 'string') return fail(400, 'Enter the code');
  // One statement, so that a code can be used only once.
  const taken = await env.DB.prepare(
    'UPDATE matches SET scorer_id = ?, scorer_device = ?, handover_code = NULL, handover_expires = NULL WHERE handover_code = ? AND handover_expires > ? RETURNING id',
  )
    .bind(user.id, deviceOf(request), code.trim().toUpperCase(), Date.now())
    .first<{ id: string }>();
  if (!taken) return fail(404, 'That code is wrong or has run out');
  const row = (await findMatch(env.DB, taken.id))!;
  return reply({ ...(await readMatch(env.DB, taken.id, row, false)), guest: row.owner_id !== user.id });
}

/** The signed-in account's renamed and merged player names. */
async function players(db: Database, user: User, method: string, request: Request) {
  if (method === 'PUT') {
    const text = await request.text();
    if (text.length > MAX_BODY) return fail(413, 'Too many player changes');
    const { links } = JSON.parse(text) as { links?: unknown };
    if (!links || typeof links !== 'object' || Array.isArray(links)) return fail(400, 'Not a player list');
    await db
      .prepare('INSERT INTO player_links (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data')
      .bind(user.id, JSON.stringify(links))
      .run();
    return reply({ saved: true });
  }
  const row = await db.prepare('SELECT data FROM player_links WHERE user_id = ?').bind(user.id).first<{ data: string }>();
  return reply({ links: row ? (JSON.parse(row.data) as unknown) : {} });
}

/** Viewing needs no sign-in. */
async function watch(env: Env, request: Request, url: URL) {
  if (url.pathname === '/api/public/matches') {
    const status = url.searchParams.get('status') === 'done' ? 'done' : 'live';
    // Matches saved before step 7 have no time (0): they still belong in Results.
    const since = status === 'live' ? Date.now() - LIVE_FOR : -1;
    const rows = await env.DB.prepare(
      'SELECT id, summary FROM matches WHERE is_public = 1 AND status = ? AND seen_at > ? AND summary IS NOT NULL ORDER BY seen_at DESC LIMIT 50',
    )
      .bind(status, since)
      .all<{ id: string; summary: string }>();
    return reply({ matches: rows.results.map((r) => ({ id: r.id, ...(JSON.parse(r.summary) as object) })) });
  }
  const [, id, live] = /^\/api\/public\/matches\/([a-z0-9-]{3,40})(\/live)?$/.exec(url.pathname) ?? [];
  if (!id) return fail(404, 'Not found');
  const found = await findMatch(env.DB, id);
  if (!found || !found.is_public) return fail(404, 'This match is not available');
  if (!live) return reply(await readMatch(env.DB, id, found, true));
  if (request.headers.get('upgrade') !== 'websocket') return fail(426, 'Expected a live connection');
  return env.ROOMS.get(env.ROOMS.idFromName(id)).fetch(request);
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

    if (pathname.startsWith('/api/public/') && method === 'GET') return await watch(env, request, url);

    const user = await currentUser(env.DB, request);
    if (pathname === '/api/me' && method === 'GET') return reply({ user: user && { name: user.name } });
    if (!user) return fail(401, 'Sign in first');

    if (pathname === '/api/matches' && method === 'GET') {
      const list = await env.DB.prepare(
        'SELECT id, updated_at AS updatedAt FROM matches WHERE owner_id = ? OR scorer_id = ? ORDER BY updated_at DESC LIMIT 500',
      )
        .bind(user.id, user.id)
        .all<{ id: string; updatedAt: number }>();
      return reply({ matches: list.results });
    }
    if (pathname === '/api/players' && (method === 'GET' || method === 'PUT')) return await players(env.DB, user, method, request);
    if (pathname === '/api/handover' && method === 'POST') return await claim(env, user, request);
    const [, id, hand] = /^\/api\/matches\/([a-z0-9-]{3,40})(\/handover)?$/.exec(pathname) ?? [];
    if (id && hand && ['GET', 'POST', 'DELETE'].includes(method)) return await handover(env, user, id, request);
    if (id && !hand) return await match(env, user, id, method, request);
    return fail(404, 'Not found');
  } catch (error) {
    if (error instanceof SyntaxError) return fail(400, 'Not valid JSON');
    console.error(error);
    return fail(500, 'Something went wrong');
  }
}
