import { useState } from 'react';
import type { SavedMatch } from '../../db/matches';
import { takeBack } from '../../online/handover';
import { unlock } from '../../online/locks';
import { ErrorNote, secondary } from '../setup/ui';

/** Shown in place of the scoring buttons once another scorer has been given the match. */
export function HandedOver({ id, code, onResume }: { id: string; code: string; onResume: (match: SavedMatch) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const back = async () => {
    setBusy(true);
    setError(null);
    try {
      const match = await takeBack(id);
      onResume(match);
      unlock(id);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not take the match back.');
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-amber-500/40 p-3 text-center text-sm">
      {code ? (
        <>
          <p>Give this code to the new scorer. On their phone: sign in, open Live, enter the code.</p>
          <p className="font-mono text-3xl font-bold tracking-widest text-amber-400">{code}</p>
          <p className="text-xs text-slate-400">The code works once, for 10 minutes.</p>
        </>
      ) : (
        <p>Another phone is now scoring this match.</p>
      )}
      <ErrorNote message={error} />
      <button type="button" className={secondary} disabled={busy} onClick={() => void back()}>Take back scoring</button>
    </section>
  );
}
