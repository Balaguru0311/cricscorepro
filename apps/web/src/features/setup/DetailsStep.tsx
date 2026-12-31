import { useState, type FormEvent } from 'react';
import { usePlayers } from '../players/usePlayers';
import { detailsError, emptyOpeners, MAX_OVERS } from './draft';
import { RulesPanel } from './RulesPanel';
import type { StepProps } from './types';
import { ErrorNote, Field, input, primary } from './ui';

export function DetailsStep({ draft, onChange }: StepProps) {
  const [error, setError] = useState<string | null>(null);
  const { matches } = usePlayers();
  const tournaments = [...new Set(matches.flatMap((m) => (m.draft.tournament ? [m.draft.tournament] : [])))];
  const set = (patch: Partial<typeof draft>) => {
    setError(null);
    onChange({ ...draft, ...patch });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const problem = detailsError(draft);
    setError(problem);
    if (!problem) onChange({ ...draft, step: 'squads' });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {(['A', 'B'] as const).map((side) => (
          <Field key={side} label={`Team ${side}`}>
            <input
              className={input}
              value={draft.teams[side]}
              onChange={(e) => set({ teams: { ...draft.teams, [side]: e.target.value } })}
            />
          </Field>
        ))}
        <Field label="Toss winner">
          <select className={input} value={draft.tossWinner} onChange={(e) => set({ tossWinner: e.target.value as 'A' | 'B', openers: emptyOpeners })}>
            <option value="A">{draft.teams.A || 'Team A'}</option>
            <option value="B">{draft.teams.B || 'Team B'}</option>
          </select>
        </Field>
        <Field label="Decision">
          <select className={input} value={draft.tossDecision} onChange={(e) => set({ tossDecision: e.target.value as 'bat' | 'bowl', openers: emptyOpeners })}>
            <option value="bat">Bat first</option>
            <option value="bowl">Bowl first</option>
          </select>
        </Field>
      </div>

      <Field label={`Overs (1 to ${MAX_OVERS})`}>
        <input
          className={input}
          type="number"
          inputMode="numeric"
          value={draft.rules.overs || ''}
          onChange={(e) => set({ rules: { ...draft.rules, overs: Number(e.target.value) } })}
        />
      </Field>
      <Field label="Tournament (optional)">
        <input className={input} list="tournaments" value={draft.tournament ?? ''} onChange={(e) => set({ tournament: e.target.value })} />
        <datalist id="tournaments">
          {tournaments.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </Field>
      <Field label="Venue">
        <input className={input} value={draft.venue} onChange={(e) => set({ venue: e.target.value })} />
      </Field>
      <Field label="Match notes">
        <input className={input} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>

      <RulesPanel rules={draft.rules} onChange={(rules) => set({ rules })} />

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={draft.isPublic !== false} onChange={(e) => set({ isPublic: e.target.checked })} />
        Show this match to everyone under Live and Results
      </label>

      <ErrorNote message={error} />
      <button type="submit" className={primary}>Next: squads</button>
    </form>
  );
}
