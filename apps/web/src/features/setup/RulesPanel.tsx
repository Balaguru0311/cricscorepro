import type { MatchRules } from '@cricscore/engine';
import { Field, input } from './ui';

type Toggle = 'wideExtraRuns' | 'freeHit' | 'byes' | 'legByes' | 'lbw' | 'hitWicket' | 'overthrows';

const toggles: [Toggle, string][] = [
  ['wideExtraRuns', 'Extra runs on a wide (ground matches)'],
  ['freeHit', 'Free hit after a no-ball'],
  ['byes', 'Byes'],
  ['legByes', 'Leg byes'],
  ['lbw', 'LBW'],
  ['hitWicket', 'Hit wicket'],
  ['overthrows', 'Overthrow button'],
];

export function RulesPanel({ rules, onChange }: { rules: MatchRules; onChange: (rules: MatchRules) => void }) {
  return (
    <details className="rounded-xl border border-amber-500/30 bg-slate-800/40 p-3">
      <summary className="cursor-pointer text-sm font-bold text-amber-400">Match rules</summary>
      <div className="mt-3 space-y-3">
        {toggles.map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-3 text-sm">
            {label}
            <input
              type="checkbox"
              className="h-5 w-5 accent-emerald-500"
              checked={rules[key]}
              onChange={(e) => onChange({ ...rules, [key]: e.target.checked })}
            />
          </label>
        ))}
        <Field label="Maximum overs per bowler (empty = no limit)">
          <input
            className={input}
            type="number"
            inputMode="numeric"
            value={rules.maxOversPerBowler ?? ''}
            onChange={(e) =>
              onChange({ ...rules, maxOversPerBowler: e.target.value === '' ? null : Number(e.target.value) })
            }
          />
        </Field>
        <Field label="Runs for a no-ball">
          <input
            className={input}
            type="number"
            inputMode="numeric"
            value={rules.noBallRuns}
            onChange={(e) => onChange({ ...rules, noBallRuns: Number(e.target.value) })}
          />
        </Field>
      </div>
    </details>
  );
}
