import type { BatterStats, MatchState, Side } from '@cricscore/engine';
import { useState } from 'react';
import { BallRow } from './BallBox';
import { MatchAwards } from './MatchAwards';
import { extrasTotal, oversText, runRate, strikeRate } from './model';

/** A batter's figures. Tapping the name shows their balls underneath. */
function BatterRow({ name, batter: b }: { name: string; batter: BatterStats }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr className="border-t border-slate-800">
        <td className="py-1 text-left">
          <button type="button" className="text-left text-sky-400 underline underline-offset-4" aria-expanded={open} onClick={() => setOpen(!open)}>
            {name} {open ? '▴' : '▾'}
          </button>
          <span className="block text-xs text-slate-400">{b.dismissal}</span>
        </td>
        <td className="font-bold">{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
        <td>{strikeRate(b.runs, b.balls)}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6} className="pt-2 pb-3 text-left">
            <div className="max-w-60 rounded-lg bg-slate-800/50 p-2">
              {b.faced.length ? (
                <BallRow balls={b.faced} label={`Balls faced by ${name}`} />
              ) : (
                <span className="text-xs text-slate-400">No balls faced yet.</span>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export function Scorecard({ state, teams, perOver }: { state: MatchState; teams: Record<Side, string>; perOver: number }) {
  return (
    <div className="space-y-5 text-sm">
      <MatchAwards state={state} teams={teams} perOver={perOver} />
      {state.innings.map((inn) => (
        <section key={inn.side} className="space-y-2">
          <h3 className="font-bold text-emerald-400">
            {teams[inn.side]} {inn.runs}/{inn.wickets} ({oversText(inn.legalBalls, perOver)} overs)
          </h3>
          <table className="w-full">
            <thead className="text-xs text-slate-400">
              <tr><th className="text-left">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr>
            </thead>
            <tbody className="text-center">
              {Object.entries(inn.batters).map(([name, b]) => (
                <BatterRow key={name} name={name} batter={b} />
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-400">
            Extras {extrasTotal(inn)} (wd {inn.extras.wide}, nb {inn.extras.noBall}, b {inn.extras.bye}, lb {inn.extras.legBye})
          </p>
          <p className="text-xs text-slate-400">Balls faced include no-balls, not wides.</p>
          <table className="w-full">
            <thead className="text-xs text-slate-400">
              <tr><th className="text-left">Bowler</th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr>
            </thead>
            <tbody className="text-center">
              {Object.entries(inn.bowlers).map(([name, f]) => (
                <tr key={name} className="border-t border-slate-800">
                  <td className="py-1 text-left">{name}</td>
                  <td>{oversText(f.balls, perOver)}</td><td>{f.runs}</td><td>{f.wickets}</td>
                  <td>{runRate(f.runs, f.balls, perOver)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ol className="space-y-2">
            {inn.overs.map((o, i) => (
              <li key={i} className="space-y-2 rounded-xl border border-slate-800 p-2">
                <p className="flex justify-between gap-2 text-xs text-slate-400">
                  <span>Over {i + 1} · {o.bowlers.join(', ')}</span>
                  <span className="shrink-0">{o.runs} {o.runs === 1 ? 'run' : 'runs'}</span>
                </p>
                <BallRow balls={o.balls} label={`Over ${i + 1}`} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
