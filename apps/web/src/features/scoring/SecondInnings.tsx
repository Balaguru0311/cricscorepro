import { useState, type FormEvent } from 'react';
import type { MatchState, Side } from '@cricscore/engine';
import { emptyOpeners, otherSide, type Openers } from '../setup/draft';
import { ErrorNote, Field, input, primary } from '../setup/ui';
import type { Why } from './PlayerSheets';

export function SecondInnings({ state, teams, why, onStart }: {
  state: MatchState;
  teams: Record<Side, string>;
  why: Why;
  onStart: (openers: Openers) => void;
}) {
  const [openers, setOpeners] = useState<Openers>(emptyOpeners);
  const [error, setError] = useState<string | null>(null);
  const first = state.innings[0]!;
  const batting = otherSide(first.side);

  const roles: [keyof Openers, string, string[]][] = [
    ['striker', 'Striker', state.squads[batting]],
    ['nonStriker', 'Non-striker', state.squads[batting]],
    ['bowler', 'Opening bowler', state.squads[first.side]],
    ['keeper', 'Wicket keeper', state.squads[first.side]],
  ];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (Object.values(openers).some((v) => !v)) return setError('Choose all four players.');
    const problem = why({ type: 'openers', ...openers });
    if (problem) return setError(problem);
    onStart(openers);
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-amber-400">
        Innings over. {teams[batting]} need {first.runs + 1} to win.
      </p>
      {roles.map(([key, label, players]) => (
        <Field key={key} label={label}>
          <select className={input} value={openers[key]} onChange={(e) => setOpeners({ ...openers, [key]: e.target.value })}>
            <option value="">Choose a player</option>
            {players.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </Field>
      ))}
      <ErrorNote message={error} />
      <button type="submit" className={primary}>Start second innings</button>
    </form>
  );
}
