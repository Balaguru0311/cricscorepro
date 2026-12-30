// Matches this phone has handed to another scorer. It must not change or upload them.
const KEY = 'cricscore2_handed';

/** Match id to the code to give the next scorer ('' once there is no code to show). */
function all(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

function write(locks: Record<string, string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(locks));
  } catch {
    // Without storage the server still refuses the old scorer.
  }
  window.dispatchEvent(new Event('lock-changed'));
}

export function watchLocks(changed: () => void) {
  window.addEventListener('lock-changed', changed);
  return () => window.removeEventListener('lock-changed', changed);
}

export const lockCode = (id: string): string | null => all()[id] ?? null;
export const lock = (id: string, code: string) => write({ ...all(), [id]: code });

export function unlock(id: string) {
  const locks = all();
  delete locks[id];
  write(locks);
}
