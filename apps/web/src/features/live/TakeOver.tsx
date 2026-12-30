import { useState, type FormEvent } from 'react';
import type { SavedMatch } from '../../db/matches';
import { claim } from '../../online/handover';
import { unlock } from '../../online/locks';
import { ErrorNote, input, secondary } from '../setup/ui';

/** For the new scorer: enter the code shown on the old scorer's phone. */
export function TakeOver({ onResume }: { onResume: (match: SavedMatch) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 6) return setError('Enter the 6-character code.');
    setBusy(true);
    setError(null);
    try {
      const match = await claim(code);
      onResume(match);
      unlock(match.id);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not take over.');
      setBusy(false);
    }
  };

  return (
    <details className="rounded-xl border border-slate-800 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Take over scoring with a code</summary>
      <form onSubmit={(e) => void submit(e)} className="mt-3 space-y-2">
        <div className="flex gap-2">
          <input className={`${input} uppercase`} aria-label="Handover code" maxLength={6} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className={secondary} disabled={busy}>Take over</button>
        </div>
        <ErrorNote message={error} />
      </form>
    </details>
  );
}
