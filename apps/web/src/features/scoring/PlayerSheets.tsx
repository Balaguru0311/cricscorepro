// Pop-ups about people: who bats next, who bowls, who keeps, and match changes.
import { useState, type FormEvent, type ReactNode } from 'react';
import type { MatchEvent, Side } from '@cricscore/engine';
import { NameCheck, question, type Question } from '../players/NameCheck';
import { currentName, personKey } from '../players/names';
import { usePlayers } from '../players/usePlayers';
import { cleanName } from '../setup/draft';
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

  const { links, people } = usePlayers();
  const [asking, setAsking] = useState<{ q: Question; side: Side } | null>(null);
  const playing = new Set([...squads.A, ...squads.B].map((p) => personKey(p, links)));

  const add = (side: Side, player: string) => {
    setAsking(null);
    if (playing.has(personKey(player, links))) return setError(`${currentName(player, links)} is already playing.`);
    onAdd({ type: 'addPlayer', side, player });
    onClose();
  };

  const addTyped = (side: Side) => {
    const typed = cleanName(name);
    if (!typed) return setError('Enter a player name.');
    const q = question(typed, people, links);
    if (q && !(q.same && playing.has(personKey(q.same, links)))) {
      setError(null);
      setAsking({ q, side });
    } else add(side, typed);
  };

  return (
    <Sheet title="Add a late player" onClose={onClose}>
      <input className={input} placeholder="Player name" value={name} onChange={(e) => { setName(e.target.value); setAsking(null); }} />
      <div className="grid grid-cols-2 gap-2">
        {(['A', 'B'] as const).map((side) => (
          <button key={side} type="button" className={secondary} onClick={() => addTyped(side)}>Add to {teams[side]}</button>
        ))}
      </div>
      {asking && (
        <NameCheck
          q={asking.q}
          people={people}
          links={links}
          onUse={(player) => add(asking.side, player)}
          onNew={(player) => add(asking.side, player)}
          onDifferent={() => setAsking({ ...asking, q: { ...asking.q, different: true } })}
          onCancel={() => setAsking(null)}
        />
      )}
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
