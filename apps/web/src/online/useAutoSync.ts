import { useEffect } from 'react';
import { pending, sync } from './sync';

/** Syncs on opening and on reconnecting, and sends each change after a second. */
export function useAutoSync(currentId: string) {
  useEffect(() => {
    let timer: number | undefined;
    const soon = () => {
      pending();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void sync(currentId, false), 1000);
    };
    const now = () => void sync(currentId);
    now();
    window.addEventListener('online', now);
    window.addEventListener('matches-changed', soon);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', now);
      window.removeEventListener('matches-changed', soon);
    };
  }, [currentId]);
}
