import { useState, type FormEvent } from 'react';
import type { Side } from '@cricscore/engine';
import { addPlayer, cleanName, movePlayer, otherSide, removePlayer, renamePlayer, setCommonPlayer, squadError } from './draft';
import { PlayerRow } from './PlayerRow';
import { namesIn } from '../players/directory';
import { changeLinks } from '../players/links';
import { NameCheck, question, type Question } from '../players/NameCheck';
import { currentName, personKey, relink } from '../players/names';
import { usePlayers } from '../players/usePlayers';
import { lastSquad, rememberSquads, renameSaved } from './storage';
import type { StepProps } from './types';
import { ErrorNote, IconButton, input, primary, secondary } from './ui';

export function SquadStep({ draft, onChange }: StepProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { matches, links, people } = usePlayers();
  const [asking, setAsking] = useState<{ q: Question; target: Side | 'common' } | null>(null);

  const inMatch = [...draft.squads.A, ...draft.squads.B, draft.commonPlayer].filter(Boolean);
  const playing = new Set(inMatch.map((p) => personKey(p, links)));
  const available = people.filter((p) => !playing.has(personKey(p, links)));

  /** Adds under this exact name, once it is known who is meant. */
  const add = (target: Side | 'common', player: string) => {
    setAsking(null);
    if (playing.has(personKey(player, links))) {
      setError(`${currentName(player, links)} is already playing.`);
      return;
    }
    const result = target === 'common' ? setCommonPlayer(draft, player) : addPlayer(draft, target, player);
    if (typeof result === 'string') {
      setError(result);
      return;
    }
    setError(null);
    setName('');
    onChange(result);
  };

  /** A typed name is checked against known players first. */
  const addTyped = (target: Side | 'common') => {
    const typed = cleanName(name);
    const q = typed ? question(typed, people, links) : null;
    if (q && !(q.same && playing.has(personKey(q.same, links)))) {
      setError(null);
      setAsking({ q, target });
    } else add(target, typed);
  };

  const move = (side: Side, player: string) => {
    const result = movePlayer(draft, side, player);
    if (typeof result === 'string') {
      setError(result);
      return;
    }
    setError(null);
    onChange(result);
  };

  const rename = (from: string, to: string) => {
    const next = cleanName(to);
    const key = personKey(from, links);
    if (people.some((p) => personKey(p, links) === personKey(next, links) && personKey(p, links) !== key)) {
      setError(`${next} is already in your players. Remove this one and pick ${next} from the list.`);
      return false;
    }
    const result = renamePlayer(draft, from, to);
    if (typeof result === 'string') {
      setError(result);
      return false;
    }
    setError(null);
    renameSaved(from, next);
    // Someone with earlier matches keeps one record under the new name.
    if (next && matches.some((m) => namesIn(m).some((n) => personKey(n, links) === key))) {
      changeLinks(relink(links, from, next, Date.now()));
    }
    onChange(result);
    return true;
  };

  const submitName = (e: FormEvent) => e.preventDefault();

  const loadLast = (side: Side) => {
    let next = draft;
    for (const old of lastSquad(draft.teams[side])) {
      const player = currentName(old, links);
      const result = addPlayer(next, side, player);
      if (typeof result !== 'string') next = result;
    }
    setError(next === draft ? 'No saved squad to add for this team.' : null);
    onChange(next);
  };

  const proceed = () => {
    const problem = squadError(draft);
    setError(problem);
    if (problem) return;
    rememberSquads(draft);
    onChange({ ...draft, step: 'openers' });
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submitName} className="space-y-2">
        <input className={input} placeholder="New player name" value={name} onChange={(e) => { setName(e.target.value); setAsking(null); }} />
        <div className="grid grid-cols-2 gap-2">
          {(['A', 'B'] as const).map((side) => (
            <button key={side} type="button" className={secondary} onClick={() => addTyped(side)}>
              Add to {draft.teams[side]}
            </button>
          ))}
        </div>
      </form>
      {asking && (
        <NameCheck
          q={asking.q}
          people={people}
          links={links}
          onUse={(player) => add(asking.target, player)}
          onNew={(player) => add(asking.target, player)}
          onDifferent={() => setAsking({ ...asking, q: { ...asking.q, different: true } })}
          onCancel={() => setAsking(null)}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        {(['A', 'B'] as const).map((side) => (
          <section key={side} className="space-y-2 rounded-xl border border-slate-800 bg-slate-800/40 p-2">
            <h3 className="text-sm font-bold">
              {draft.teams[side]} <span className="text-slate-400">({draft.squads[side].length})</span>
            </h3>
            {draft.squads[side].map((player) => (
              <PlayerRow
                key={player}
                name={player}
                onRename={(next) => rename(player, next)}
                onRemove={() => onChange(removePlayer(draft, side, player))}
              >
                <IconButton icon="swap" label={`Move ${player} to ${draft.teams[otherSide(side)]}`} onClick={() => move(side, player)} />
              </PlayerRow>
            ))}
            <button type="button" className="text-xs text-emerald-400" onClick={() => loadLast(side)}>
              Use last squad
            </button>
          </section>
        ))}
      </div>

      {available.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs text-slate-400">Saved players</h3>
          {available.map((player) => (
            <div key={player} className="flex items-center gap-2 text-sm">
              <span className="flex-1">{player}</span>
              {(['A', 'B'] as const).map((side) => (
                <button key={side} type="button" className={secondary} aria-label={`Add ${player} to ${draft.teams[side]}`} onClick={() => add(side, player)}>
                  {side}
                </button>
              ))}
            </div>
          ))}
        </section>
      )}

      <section className="space-y-2 rounded-xl border border-purple-500/30 bg-purple-950/30 p-3">
        <h3 className="text-sm font-bold text-purple-300">Common player (optional)</h3>
        {draft.commonPlayer ? (
          <PlayerRow
            key={draft.commonPlayer}
            name={draft.commonPlayer}
            onRename={(next) => rename(draft.commonPlayer, next)}
            onRemove={() => onChange(setCommonPlayer(draft, ''))}
          />
        ) : (
          <button type="button" className={secondary} disabled={!name.trim()} onClick={() => addTyped('common')}>
            {name.trim() ? `Make ${name.trim()} the common player` : 'Type a name above first'}
          </button>
        )}
      </section>

      <ErrorNote message={error} />
      <div className="flex gap-2">
        <button type="button" className={secondary} onClick={() => onChange({ ...draft, step: 'details' })}>Back</button>
        <button type="button" className={primary} onClick={proceed}>Next: openers</button>
      </div>
    </div>
  );
}
