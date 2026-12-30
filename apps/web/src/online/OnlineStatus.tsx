import { useEffect, useState } from 'react';
import { signedInName } from './api';
import { syncState } from './sync';

/** One line under the scoring screen: who can see this match, and is it saved. */
export function OnlineStatus({ isPublic, done }: { isPublic: boolean; done: boolean }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const update = () => setTick((t) => t + 1);
    window.addEventListener('sync-state', update);
    return () => window.removeEventListener('sync-state', update);
  }, []);

  let text = 'Only on this phone. Sign in under History to show it live.';
  if (signedInName()) {
    const saved = { off: '', syncing: 'Saving…', done: 'Saved online', waiting: 'Waiting for network' }[syncState()];
    const seen = !isPublic ? 'Private match' : done ? 'Shown to everyone under Results' : 'Shown to everyone under Live';
    text = saved ? `${seen} · ${saved}` : seen;
  }
  return <p className="text-center text-xs text-slate-400">{text}</p>;
}
