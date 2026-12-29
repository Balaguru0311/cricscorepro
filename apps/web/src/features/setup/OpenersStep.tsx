import { useState, type FormEvent } from 'react';
import { battingFirst, newId, openersError, otherSide, playersFor, type Openers } from './draft';
import type { StepProps } from './types';
import { ErrorNote, Field, input, primary, secondary } from './ui';

export function OpenersStep({ draft, onChange }: StepProps) {
  const [error, setError] = useState<string | null>(null);
  const batting = battingFirst(draft);
  const bowling = otherSide(batting);

  const roles: [keyof Openers, string, string[]][] = [
    ['striker', 'Striker', playersFor(draft, batting)],
    ['nonStriker', 'Non-striker', playersFor(draft, batting)],
    ['bowler', 'Opening bowler', playersFor(draft, bowling)],
    ['keeper', 'Wicket keeper', playersFor(draft, bowling)],
  ];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = openersError(draft);
    setError(problem);
    if (!problem) onChange({ ...draft, id: draft.id || newId(), step: 'ready' });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-slate-300">
        Batting: <b className="text-emerald-400">{draft.teams[batting]}</b> · Bowling:{' '}
        <b className="text-emerald-400">{draft.teams[bowling]}</b>
      </p>
      {roles.map(([key, label, players]) => (
        <Field key={key} label={label}>
          <select
            className={input}
            value={draft.openers[key]}
            onChange={(e) => {
              setError(null);
              onChange({ ...draft, openers: { ...draft.openers, [key]: e.target.value } });
            }}
          >
            <option value="">Choose a player</option>
            {players.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </Field>
      ))}
      <ErrorNote message={error} />
      <div className="flex gap-2">
        <button type="button" className={secondary} onClick={() => onChange({ ...draft, step: 'squads' })}>Back</button>
        <button type="submit" className={primary}>Start innings</button>
      </div>
    </form>
  );
}
