import { useState } from 'react';
import type { SavedMatch } from '../../db/matches';
import { cancelHandover } from '../../online/handover';
import { TakeOver } from '../live/TakeOver';
import { ErrorNote, secondary } from '../setup/ui';

/** Shown in place of the scoring buttons while this phone is not the scorer. */
export function HandedOver({ id, code, onResume }: { id: string; code: string; onResume: (match: SavedMatch) => void }) {
  const [error, setError] = useState<string | null>(null);

  const cancel = () => {
    setError(null);
    cancelHandover(id).catch((problem: unknown) => {
      setError(problem instanceof Error ? problem.message : 'Could not cancel.');
    });
  };

  return (
    <section className="space-y-3 rounded-xl border border-amber-500/40 p-3 text-center text-sm">
      {code ? (
        <>
          <p>Give this code to the new scorer. On their phone: sign in, open Live, enter the code.</p>
          <p className="font-mono text-3xl font-bold tracking-widest text-amber-400">{code}</p>
          <p className="text-xs text-slate-400">The code works once, for 10 minutes.</p>
          <button type="button" className={secondary} onClick={cancel}>Cancel handover</button>
        </>
      ) : (
        <p>Another phone is scoring this match.</p>
      )}
      <ErrorNote message={error} />
      <p className="text-xs text-slate-400">To score here again, ask the scorer to hand over and enter their code.</p>
      <div className="text-left">
        <TakeOver onResume={onResume} />
      </div>
    </section>
  );
}
