// Best batter, best bowler and player of the match, worked out from a finished scorecard.
import type { MatchState, Side } from '@cricscore/engine';

export const POINTS = { run: 1, four: 1, six: 2, wicket: 20, fielding: 8 };

export interface Performance {
  name: string;
  /** null for a common player, who is on both sides. */
  side: Side | null;
  batted: boolean;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  bowled: number;
  conceded: number;
  wickets: number;
  /** Catches, stumpings and run outs. */
  fielding: number;
  /** Runs fewer than the match scoring rate would expect from the balls bowled. */
  saved: number;
  points: number;
}

export interface Awards {
  batter: Performance | null;
  bowler: Performance | null;
  player: Performance | null;
}

export function performances(state: MatchState): Performance[] {
  const { A, B } = state.squads;
  const all = new Map<string, Performance>();
  for (const name of new Set([...A, ...B])) {
    const side = A.includes(name) ? (B.includes(name) ? null : 'A') : 'B';
    all.set(name, { name, side, batted: false, runs: 0, balls: 0, fours: 0, sixes: 0, bowled: 0, conceded: 0, wickets: 0, fielding: 0, saved: 0, points: 0 });
  }
  const runs = state.innings.reduce((sum, inn) => sum + inn.runs, 0);
  const balls = state.innings.reduce((sum, inn) => sum + inn.legalBalls, 0);
  const rate = balls ? runs / balls : 0;

  for (const inn of state.innings) {
    for (const [name, b] of Object.entries(inn.batters)) {
      const p = all.get(name);
      if (p) {
        p.batted = true;
        p.runs += b.runs;
        p.balls += b.balls;
        p.fours += b.fours;
        p.sixes += b.sixes;
      }
      // The fielder's name is part of how the batter got out: "c Ravi b Mani".
      for (const f of all.values()) {
        const d = b.dismissal;
        if (d.startsWith(`c ${f.name} b `) || d.startsWith(`st ${f.name} b `) || d === `run out (${f.name})`) f.fielding += 1;
      }
    }
    for (const [name, f] of Object.entries(inn.bowlers)) {
      const p = all.get(name);
      if (!p) continue;
      p.bowled += f.balls;
      p.conceded += f.runs;
      p.wickets += f.wickets;
      p.saved += f.balls * rate - f.runs;
    }
  }
  for (const p of all.values()) {
    p.points = Math.round(
      p.runs * POINTS.run + p.fours * POINTS.four + p.sixes * POINTS.six +
      p.wickets * POINTS.wicket + p.fielding * POINTS.fielding + p.saved,
    );
  }
  return [...all.values()];
}

/** Which side won, read from the engine's result line. */
const winner = (result: string): Side | null => (result.startsWith('Team A won') ? 'A' : result.startsWith('Team B won') ? 'B' : null);

export function awards(state: MatchState): Awards | null {
  if (!state.result) return null;
  const everyone = performances(state);
  const won = winner(state.result);
  // Level players: the one on the winning side comes first.
  const onWinner = (p: Performance) => Number(p.side === won);
  const best = (list: Performance[], order: (a: Performance, b: Performance) => number) =>
    [...list].sort((a, b) => order(a, b) || onWinner(b) - onWinner(a))[0] ?? null;

  return {
    batter: best(everyone.filter((p) => p.runs > 0), (a, b) => b.runs - a.runs || a.balls - b.balls),
    bowler: best(everyone.filter((p) => p.bowled > 0), (a, b) => b.wickets - a.wickets || b.saved - a.saved),
    player: best(everyone.filter((p) => p.batted || p.bowled > 0 || p.fielding > 0), (a, b) => b.points - a.points),
  };
}
