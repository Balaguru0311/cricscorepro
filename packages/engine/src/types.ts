export type PlayerId = string;
export type Side = 'A' | 'B';

export interface MatchRules {
  overs: number;
  ballsPerOver: number;
  /** false (turf): a wide is 1 run only; stumped / hit wicket allowed. true (ground): runs can be added. */
  wideExtraRuns: boolean;
  noBallRuns: number;
  freeHit: boolean;
  maxOversPerBowler: number | null;
  byes: boolean;
  legByes: boolean;
  lbw: boolean;
  hitWicket: boolean;
  overthrows: boolean;
}

export interface MatchSetup {
  rules: MatchRules;
  squads: Record<Side, PlayerId[]>;
  commonPlayer?: PlayerId;
  battingFirst: Side;
}

export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'runOut' | 'stumped' | 'hitWicket';

export interface Wicket {
  kind: WicketKind;
  /** Defaults to the striker. Only a run out can dismiss the non-striker. */
  out?: PlayerId;
  /** Required for caught and run out. Stumped uses the current keeper. */
  fielder?: PlayerId;
  /** Run out only: set when the batters' ends differ from what the completed runs imply. */
  swapEnds?: boolean;
}

export interface Delivery {
  type: 'delivery';
  extra?: 'wide' | 'noBall' | 'bye' | 'legBye';
  /** Runs taken, not counting the wide / no-ball penalty. */
  runs: number;
  /** No-ball only: how the runs were scored. Default 'bat'. */
  noBallRunsAs?: 'bat' | 'bye' | 'legBye';
  /** How many of `runs` came from an overthrow. 4 means it reached the boundary. */
  overthrow?: number;
  wicket?: Wicket;
}

export type MatchEvent =
  | Delivery
  | { type: 'openers'; striker: PlayerId; nonStriker: PlayerId; bowler: PlayerId; keeper?: PlayerId }
  | { type: 'batterIn'; player: PlayerId }
  | { type: 'bowler'; player: PlayerId }
  | { type: 'keeper'; player: PlayerId }
  | { type: 'retire'; player: PlayerId; kind: 'hurt' | 'out' }
  | { type: 'swapStrike' }
  | { type: 'addPlayer'; side: Side; player: PlayerId }
  | { type: 'setOvers'; overs: number };

export interface BatterStats {
  runs: number; balls: number; fours: number; sixes: number;
  status: 'batting' | 'out' | 'retiredHurt';
  dismissal: string;
  /** One entry per ball for this batter: runs off the bat, "NB", "OT", "+W" when out. */
  faced: string[];
}
export interface BowlerStats { balls: number; runs: number; wickets: number }
export interface Over { balls: string[]; runs: number; legal: number; bowlers: PlayerId[] }

export interface Innings {
  side: Side;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: { wide: number; noBall: number; bye: number; legBye: number };
  batters: Record<PlayerId, BatterStats>;
  bowlers: Record<PlayerId, BowlerStats>;
  overs: Over[];
  striker: PlayerId | null;
  nonStriker: PlayerId | null;
  bowler: PlayerId | null;
  keeper: PlayerId | null;
  lastOverBowler: PlayerId | null;
  freeHit: boolean;
  complete: boolean;
}

export interface MatchState {
  overs: number;
  squads: Record<Side, PlayerId[]>;
  innings: Innings[];
  result: string | null;
}
