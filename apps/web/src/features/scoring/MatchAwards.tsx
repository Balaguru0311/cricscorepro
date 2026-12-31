import type { MatchState, Side } from '@cricscore/engine';
import { useState } from 'react';
import { awards, POINTS, type Performance } from './awards';
import { oversText } from './model';

/** Awards of a finished match, shown on tap. */
export function MatchAwards({ state, teams, perOver }: { state: MatchState; teams: Record<Side, string>; perOver: number }) {
  const [open, setOpen] = useState(false);
  const found = awards(state);
  if (!found) return null;

  const batting = (p: Performance) => `${p.runs} (${p.balls})`;
  const bowling = (p: Performance) => `${p.wickets}/${p.conceded} in ${oversText(p.bowled, perOver)} overs`;
  const all = (p: Performance) =>
    [p.batted && batting(p), p.bowled > 0 && bowling(p), p.fielding > 0 && `${p.fielding} in the field`, `${p.points} points`]
      .filter(Boolean)
      .join(' · ');
  const rows = [
    { title: 'Player of the match', p: found.player, figures: all },
    { title: 'Best batter', p: found.batter, figures: batting },
    { title: 'Best bowler', p: found.bowler, figures: bowling },
  ];

  return (
    <div className="space-y-2">
      <button type="button" className="text-sky-400 underline underline-offset-4" aria-expanded={open} onClick={() => setOpen(!open)}>
        Match awards {open ? '▴' : '▾'}
      </button>
      {open && (
        <dl className="space-y-2 rounded-xl border border-amber-500/40 p-3">
          {rows.map(({ title, p, figures }) =>
            p ? (
              <div key={title}>
                <dt className="text-xs text-amber-400">{title}</dt>
                <dd>
                  <b>{p.name}</b> <span className="text-slate-400">({p.side ? teams[p.side] : 'common player'})</span>
                  <span className="block text-xs text-slate-400">{figures(p)}</span>
                </dd>
              </div>
            ) : null,
          )}
          <p className="text-xs text-slate-400">
            Points: {POINTS.run} a run, {POINTS.four} extra for a four, {POINTS.six} for a six, {POINTS.wicket} a wicket, {POINTS.fielding} a catch, stumping or run out, plus or minus runs saved by bowling.
          </p>
        </dl>
      )}
    </div>
  );
}
