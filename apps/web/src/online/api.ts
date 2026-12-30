// Calls to the server.
export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json()) as T & { error?: string; code?: string };
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'Request failed', data.code);
  return data;
}

const USER = 'cricscore2_user';

/** The signed-in name is remembered so that nothing is sent when nobody is signed in. */
export function signedInName(): string {
  try {
    return localStorage.getItem(USER) ?? '';
  } catch {
    return '';
  }
}

export function rememberName(name: string) {
  try {
    if (name) localStorage.setItem(USER, name);
    else localStorage.removeItem(USER);
  } catch {
    // Without storage the person signs in again next time.
  }
}
