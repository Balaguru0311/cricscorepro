import { useEffect } from 'react';
import { sync } from './sync';

/** Saves online on opening, on reconnecting and a few seconds after each change. */
export function useAutoSync(currentId: string) {
  useEffect(() => {
    let timer: number | undefined;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void sync(currentId), 3000);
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
