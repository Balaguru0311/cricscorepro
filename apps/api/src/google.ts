// Checks the sign-in token Google gives the app.
export interface GoogleUser { sub: string; name: string }
export type Key = JsonWebKey & { kid?: string };
export type GetKeys = () => Promise<Key[]>;

let cached: { keys: Key[]; until: number } | null = null;

export const googleKeys: GetKeys = async () => {
  if (cached && cached.until > Date.now()) return cached.keys;
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!response.ok) throw new Error('Could not read Google keys');
  const { keys } = (await response.json()) as { keys: Key[] };
  cached = { keys, until: Date.now() + 60 * 60 * 1000 };
  return keys;
};

const bytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (part: string) => JSON.parse(new TextDecoder().decode(bytes(part))) as Record<string, unknown>;

/** Returns the person, or null unless the token is signed by Google, for this app and still in date. */
export async function verifyGoogleToken(token: string, clientId: string, getKeys: GetKeys): Promise<GoogleUser | null> {
  const [head, body, signature] = token.split('.');
  if (!head || !body || !signature) return null;
  try {
    const header = json(head);
    if (header.alg !== 'RS256') return null;
    const jwk = (await getKeys()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    const signed = new TextEncoder().encode(`${head}.${body}`);
    if (!(await crypto.subtle.verify(algorithm, key, bytes(signature), signed))) return null;

    const claims = json(body);
    const issuer = claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
    if (!issuer || claims.aud !== clientId || typeof claims.exp !== 'number') return null;
    if (claims.exp * 1000 < Date.now() || typeof claims.sub !== 'string') return null;
    return { sub: claims.sub, name: typeof claims.name === 'string' ? claims.name : 'Scorer' };
  } catch {
    return null;
  }
}
