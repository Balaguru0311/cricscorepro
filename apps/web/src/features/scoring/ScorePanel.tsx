import type { MatchState, Side } from '@cricscore/engine';
import { BallRow } from './BallBox';
import { chase, currentInnings, oversText, runRate, strikeRate } from './model';

export function ScorePanel({ state, teams, perOver }: { state: MatchState; teams: Record<Side, string>; perOver: number }) {
  const inn = currentInnings(state);
  const target = state.innings.length === 2 ? chase(state, perOver) : null;
  const over = inn.overs[inn.overs.length - 1];
  const bowler = inn.bowler ?? inn.lastOverBowler;
  const figures = bowler ? inn.bowlers[bowler] : undefined;

  return (
    <div className="space-y-3">
      <section className="rounded-xl bg-slate-800 p-3">
        <p className="text-xs text-slate-400">{teams[inn.side]}</p>
        <p className="text-3xl font-bold">
          {inn.runs}/{inn.wickets}{' '}
          <span className="text-sm font-normal text-slate-400">
            {oversText(inn.legalBalls, perOver)} of {state.overs} overs
          </span>
        </p>
        <p className="text-xs text-slate-400">Run rate {runRate(inn.runs, inn.legalBalls, perOver)}</p>
        {target && !state.result && (
          <p className="text-sm text-amber-400">
            Target {target.target} · need {target.need} from {target.ballsLeft} balls · required rate {target.requiredRate}
          </p>
        )}
        {inn.freeHit && <p className="text-sm font-bold text-amber-400">FREE HIT</p>}
      </section>

      <table className="w-full text-sm">
        <thead className="text-xs text-slate-400">
          <tr><th className="text-left">Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr>
        </thead>
        <tbody className="text-center">
          {[inn.striker, inn.nonStriker].map((name) => {
            const b = name ? inn.batters[name] : undefined;
            if (!name || !b) return null;
            return (
              <tr key={name}>
                <td className="text-left">{name}{name === inn.striker && ' *'}</td>
                <td className="font-bold">{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
                <td>{strikeRate(b.runs, b.balls)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="rounded-xl border border-slate-800 p-2 text-sm">
        {bowler && (
          <p className='flex justify-between'>
            <b>Bowler : {bowler} : {oversText(figures?.balls ?? 0, perOver)} - {figures?.runs ?? 0} - {figures?.wickets ?? 0}</b>
          {inn.keeper && <span> <b>Keeper: </b>{inn.keeper}</span>}
          </p>
        )}
        <div className="mt-2">
          <BallRow balls={over?.balls ?? []} label="This over" />
        </div>
      </div>
    </div>
  );
}
