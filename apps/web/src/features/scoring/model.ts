// Questions the scoring screens ask about a match. No React here, so it can be tested.
import { apply, RuleError, type Innings, type MatchEvent, type MatchSetup, type MatchState, type Side } from '@cricscore/engine';

/** Why the engine would refuse this event, or null if it is allowed. */
export function refusal(setup: MatchSetup, state: MatchState, event: MatchEvent): string | null {
  try {
    apply(setup, state, event);
    return null;
  } catch (error) {
    if (error instanceof RuleError) return error.message;
    throw error;
  }
}

export const currentInnings = (state: MatchState): Innings => state.innings[state.innings.length - 1]!;

export type Need = 'secondInnings' | 'batter' | 'bowler' | 'result' | 'ball';

/** What has to happen before the next ball. */
export function nextNeed(state: MatchState): Need {
  const inn = currentInnings(state);
  if (state.result) return 'result';
  if (inn.complete) return 'secondInnings';
  if (!inn.striker || !inn.nonStriker) return 'batter';
  if (!inn.bowler) return 'bowler';
  return 'ball';
}

export const oversText = (balls: number, perOver: number) => `${Math.floor(balls / perOver)}.${balls % perOver}`;

export const runRate = (runs: number, balls: number, perOver: number) =>
  balls ? ((runs * perOver) / balls).toFixed(2) : '0.00';

export const strikeRate = (runs: number, balls: number) => (balls ? ((runs * 100) / balls).toFixed(0) : '0');

/** Target figures for the side batting second. */
export function chase(state: MatchState, perOver: number) {
  const [first, second] = state.innings;
  if (!first?.complete) return null;
  const target = first.runs + 1;
  const need = Math.max(target - (second?.runs ?? 0), 0);
  const ballsLeft = Math.max(state.overs * perOver - (second?.legalBalls ?? 0), 0);
  return { target, need, ballsLeft, requiredRate: runRate(need, ballsLeft, perOver) };
}

/** The engine calls the sides "Team A" and "Team B". */
export const withTeamNames = (text: string, teams: Record<Side, string>) =>
  text.replace(/^Team ([AB])\b/, (_, side: Side) => teams[side]);

export const extrasTotal = (inn: Innings) => inn.extras.wide + inn.extras.noBall + inn.extras.bye + inn.extras.legBye;
