// Pop-ups about people: who bats next, who bowls, who keeps, and match changes.
import { useState, type FormEvent, type ReactNode } from 'react';
import type { MatchEvent, Side } from '@cricscore/engine';
import { cleanName, sameName } from '../setup/draft';
import { ErrorNote, Field, input, primary, secondary } from '../setup/ui';
import { Sheet } from './Sheet';

export type Why = (event: MatchEvent) => string | null;

/** Lists a squad. Players the engine would refuse are greyed out with the reason. */
export function PickPlayer({ title, players, type, why, onPick, onClose, children }: {
  title: string;
  players: string[];
  type: 'batterIn' | 'bowler' | 'keeper';
  why: Why;
  onPick: (event: MatchEvent) => void;
  onClose?: () => void;
  children?: ReactNode;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {players.map((player) => {
        const event: MatchEvent = { type, player };
        const reason = why(event);
        return (
          <button
            key={player}
            type="button"
            disabled={reason !== null}
            className={`${secondary} flex w-full justify-between gap-2 text-left disabled:opacity-40`}
            onClick={() => onPick(event)}
          >
            <span>{player}</span>
            {reason && <span className="text-xs font-normal">{reason.replace(`${player} `, '')}</span>}
          </button>
        );
      })}
      {children}
    </Sheet>
  );
}

export function AddPlayerSheet({ teams, squads, onAdd, onClose }: {
  teams: Record<Side, string>;
  squads: Record<Side, string[]>;
  onAdd: (event: MatchEvent) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = (side: Side) => {
    const player = cleanName(name);
    if (!player) return setError('Enter a player name.');
    if ([...squads.A, ...squads.B].some((p) => sameName(p, player))) return setError(`${player} is already playing.`);
    onAdd({ type: 'addPlayer', side, player });
    onClose();
  };

  return (
    <Sheet title="Add a late player" onClose={onClose}>
      <input className={input} placeholder="Player name" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        {(['A', 'B'] as const).map((side) => (
          <button key={side} type="button" className={secondary} onClick={() => add(side)}>Add to {teams[side]}</button>
        ))}
      </div>
      <ErrorNote message={error} />
    </Sheet>
  );
}

export function OversSheet({ overs, why, onSave, onClose }: {
  overs: number;
  why: Why;
  onSave: (event: MatchEvent) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(String(overs));
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const event: MatchEvent = { type: 'setOvers', overs: Number(value) };
    const problem = why(event);
    if (problem) return setError(problem);
    onSave(event);
    onClose();
  };

  return (
    <Sheet title="Change overs" onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Overs in each innings">
          <input className={input} type="number" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <ErrorNote message={error} />
        <button type="submit" className={primary}>Save</button>
      </form>
    </Sheet>
  );
}
