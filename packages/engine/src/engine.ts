import type { Delivery, Innings, MatchEvent, MatchSetup, MatchState, PlayerId, Side, Wicket } from './types';

export class RuleError extends Error {}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RuleError(message);
}

const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');
const isCount = (n: number) => Number.isInteger(n) && n >= 0;

/** The whole match is derived from setup + events. Undo = drop the last event. */
export function replay(setup: MatchSetup, events: readonly MatchEvent[]): MatchState {
  return events.reduce((state, event) => apply(setup, state, event), start(setup));
}

export function start(setup: MatchSetup): MatchState {
  const common = setup.commonPlayer;
  const squad = (s: Side) => [...new Set([...setup.squads[s], ...(common ? [common] : [])])];
  const squads = { A: squad('A'), B: squad('B') };
  check(squads.A.length >= 2 && squads.B.length >= 2, 'Each side needs at least 2 players');
  check(squads.A.every((p) => p === common || !squads.B.includes(p)), 'Only the common player can be in both squads');
  check(isCount(setup.rules.overs) && setup.rules.overs > 0, 'Overs must be at least 1');
  return { overs: setup.rules.overs, squads, innings: [newInnings(setup.battingFirst)], result: null };
}

function newInnings(side: Side): Innings {
  return {
    side, runs: 0, wickets: 0, legalBalls: 0,
    extras: { wide: 0, noBall: 0, bye: 0, legBye: 0 },
    batters: {}, bowlers: {}, overs: [],
    striker: null, nonStriker: null, bowler: null, keeper: null, lastOverBowler: null,
    freeHit: false, complete: false,
  };
}

export function apply(setup: MatchSetup, previous: MatchState, event: MatchEvent): MatchState {
  const state = structuredClone(previous);
  check(!state.result, 'The match is over');
  let inn = state.innings[state.innings.length - 1]!;
  if (inn.complete) {
    inn = newInnings(other(inn.side));
    state.innings.push(inn);
  }
  const batting = state.squads[inn.side];
  const bowling = state.squads[other(inn.side)];

  switch (event.type) {
    case 'openers': {
      check(Object.keys(inn.batters).length === 0, 'The innings has already started');
      check(event.striker !== event.nonStriker, 'Openers must be two different players');
      sendIn(inn, batting, event.striker);
      inn.striker = event.striker;
      sendIn(inn, batting, event.nonStriker);
      inn.nonStriker = event.nonStriker;
      setBowler(setup, inn, bowling, event.bowler);
      if (event.keeper) setKeeper(inn, bowling, event.keeper);
      break;
    }
    case 'batterIn': {
      check(!inn.striker || !inn.nonStriker, 'Both batters are already at the crease');
      sendIn(inn, batting, event.player);
      if (!inn.striker) inn.striker = event.player;
      else inn.nonStriker = event.player;
      // A common player who comes in to bat gives up bowling or keeping.
      if (inn.bowler === event.player) inn.bowler = null;
      if (inn.keeper === event.player) inn.keeper = null;
      break;
    }
    case 'bowler':
      setBowler(setup, inn, bowling, event.player);
      break;
    case 'keeper':
      setKeeper(inn, bowling, event.player);
      break;
    case 'swapStrike':
      swap(inn);
      break;
    case 'retire': {
      check(event.player === inn.striker || event.player === inn.nonStriker, 'Only a batter at the crease can retire');
      const b = inn.batters[event.player]!;
      b.status = event.kind === 'out' ? 'out' : 'retiredHurt';
      b.dismissal = event.kind === 'out' ? 'retired out' : 'retired hurt';
      if (event.kind === 'out') inn.wickets += 1;
      leaveCrease(inn, event.player);
      break;
    }
    case 'addPlayer': {
      const elsewhere = state.squads[other(event.side)].includes(event.player);
      check(!state.squads[event.side].includes(event.player) && !elsewhere, 'Player is already in a squad');
      state.squads[event.side].push(event.player);
      break;
    }
    case 'setOvers': {
      check(state.innings.length === 1, 'Overs can only change in the first innings');
      const bowled = Math.floor(inn.legalBalls / setup.rules.ballsPerOver);
      check(isCount(event.overs) && event.overs > bowled, `Overs must be more than ${bowled}`);
      state.overs = event.overs;
      break;
    }
    case 'delivery':
      deliver(setup, inn, bowling, event);
      break;
  }
  finish(setup, state, inn);
  return state;
}

function sendIn(inn: Innings, squad: PlayerId[], player: PlayerId) {
  check(squad.includes(player), `${player} is not in the batting squad`);
  const seen = inn.batters[player];
  check(!seen || seen.status === 'retiredHurt', `${player} has already batted`);
  if (seen) {
    seen.status = 'batting';
    seen.dismissal = 'not out';
  } else {
    inn.batters[player] = { runs: 0, balls: 0, fours: 0, sixes: 0, status: 'batting', dismissal: 'not out', faced: [] };
  }
}

const atCrease = (inn: Innings, p: PlayerId) => inn.striker === p || inn.nonStriker === p;

function setBowler(setup: MatchSetup, inn: Innings, squad: PlayerId[], player: PlayerId) {
  check(squad.includes(player), `${player} is not in the bowling squad`);
  check(!atCrease(inn, player), `${player} is batting and cannot bowl`);
  check(player !== inn.keeper, `${player} is keeping wicket and cannot bowl`);
  check(player !== inn.lastOverBowler, `${player} bowled the last over`);
  const { maxOversPerBowler: max, ballsPerOver } = setup.rules;
  check(max === null || (inn.bowlers[player]?.balls ?? 0) < max * ballsPerOver, `${player} has no overs left`);
  inn.bowler = player;
}

function setKeeper(inn: Innings, squad: PlayerId[], player: PlayerId) {
  check(squad.includes(player), `${player} is not in the bowling squad`);
  check(!atCrease(inn, player), `${player} is batting and cannot keep`);
  check(player !== inn.bowler, `${player} is bowling and cannot keep`);
  inn.keeper = player;
}

function swap(inn: Innings) {
  [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
}

function leaveCrease(inn: Innings, player: PlayerId) {
  if (inn.striker === player) inn.striker = null;
  else inn.nonStriker = null;
}

function checkWicket(setup: MatchSetup, inn: Innings, d: Delivery, w: Wicket) {
  const { rules } = setup;
  check(w.kind !== 'lbw' || rules.lbw, 'LBW is off for this match');
  check(w.kind !== 'hitWicket' || rules.hitWicket, 'Hit wicket is off for this match');
  if (w.kind === 'runOut') {
    check(d.extra !== 'wide' || rules.wideExtraRuns, 'With extra wide runs off, a wide allows only stumped or hit wicket');
    return;
  }
  check(!inn.freeHit, 'Only a run out counts on a free hit');
  check(d.runs === 0, 'Runs can only be completed with a run out');
  check(!w.out || w.out === inn.striker, 'Only a run out can dismiss the non-striker');
  if (d.extra === 'wide') check(w.kind === 'stumped' || w.kind === 'hitWicket', 'A wide allows only stumped, hit wicket or run out');
  else check(!d.extra, 'Only a run out is possible on this delivery');
}

function deliver(setup: MatchSetup, inn: Innings, bowling: PlayerId[], d: Delivery) {
  const { rules } = setup;
  const { striker, nonStriker, bowler } = inn;
  check(striker && nonStriker, 'Choose the next batter first');
  check(bowler, 'Choose a bowler first');
  check(isCount(d.runs), 'Runs must be 0 or more');
  check(d.extra !== 'wide' || d.runs === 0 || rules.wideExtraRuns, 'Extra runs on a wide are off for this match');
  check(d.extra !== 'bye' || rules.byes, 'Byes are off for this match');
  check(d.extra !== 'legBye' || rules.legByes, 'Leg byes are off for this match');
  const boundaryThrow = d.overthrow === 4;
  if (d.overthrow !== undefined) {
    check(rules.overthrows, 'Overthrows are off for this match');
    check(d.extra !== 'wide' && d.extra !== 'noBall', 'Record an overthrow on a fair ball only');
    check(Number.isInteger(d.overthrow) && d.overthrow >= 1 && d.overthrow <= 4 && d.overthrow <= d.runs, 'Overthrow runs must be 1 to 4');
    check(!boundaryThrow || !d.wicket, 'No run out when the overthrow reaches the boundary');
  }
  if (d.wicket) checkWicket(setup, inn, d, d.wicket);

  const legal = d.extra !== 'wide' && d.extra !== 'noBall';
  const penalty = d.extra === 'wide' ? 1 : d.extra === 'noBall' ? rules.noBallRuns : 0;
  const offBat = !d.extra || (d.extra === 'noBall' && (d.noBallRunsAs ?? 'bat') === 'bat');
  const total = penalty + d.runs;

  const batter = inn.batters[striker]!;
  if (d.extra !== 'wide') batter.balls += 1;
  if (offBat) {
    batter.runs += d.runs;
    // Runs made up with an overthrow are not counted as a four or six off the bat.
    if (d.overthrow === undefined && d.runs === 4) batter.fours += 1;
    if (d.overthrow === undefined && d.runs === 6) batter.sixes += 1;
  }

  if (d.extra === 'wide') inn.extras.wide += total;
  if (d.extra === 'noBall') {
    inn.extras.noBall += penalty;
    if (d.noBallRunsAs === 'bye') inn.extras.bye += d.runs;
    if (d.noBallRunsAs === 'legBye') inn.extras.legBye += d.runs;
  }
  if (d.extra === 'bye') inn.extras.bye += d.runs;
  if (d.extra === 'legBye') inn.extras.legBye += d.runs;

  const figures = (inn.bowlers[bowler] ??= { balls: 0, runs: 0, wickets: 0 });
  figures.runs += d.extra === 'wide' || offBat ? total : penalty;
  if (legal) {
    figures.balls += 1;
    inn.legalBalls += 1;
  }
  inn.runs += total;

  // A new over starts when there is none, or the last one has its full legal balls.
  let over = inn.overs[inn.overs.length - 1];
  if (!over || over.legal === rules.ballsPerOver) inn.overs.push((over = { balls: [], runs: 0, legal: 0, bowlers: [] }));
  if (!over.bowlers.includes(bowler)) over.bowlers.push(bowler);
  const tag = d.extra ? { wide: 'WD', noBall: 'NB', bye: 'B', legBye: 'LB' }[d.extra] : '';
  const thrown = d.overthrow === undefined ? '' : 'OT';
  over.balls.push(`${tag || thrown ? total + tag + thrown : total}${d.wicket ? '+W' : ''}`);
  over.runs += total;
  if (legal) over.legal += 1;

  // At the boundary only the completed runs move the batters.
  if ((boundaryThrow ? d.runs - 4 : d.runs) % 2 === 1) swap(inn);

  const w = d.wicket;
  // A wide is not a ball faced, but it is listed when it gets the striker out.
  const strikerOut = w !== undefined && (w.out ?? striker) === striker;
  if (d.extra !== 'wide' || strikerOut) {
    const scored = offBat ? d.runs : 0;
    const kind = d.extra === 'noBall' ? 'NB' : d.extra === 'wide' ? 'WD' : thrown && offBat ? 'OT' : '';
    batter.faced.push(`${scored || !kind ? scored : ''}${kind}${strikerOut ? '+W' : ''}`);
  }
  if (w) {
    const out = w.out ?? striker;
    check(out === striker || out === nonStriker, 'The dismissed player is not batting');
    let fielder: PlayerId | null | undefined = w.fielder;
    if (w.kind === 'stumped') {
      fielder = inn.keeper;
      check(fielder, 'Choose a wicket keeper before recording a stumping');
    }
    if (w.kind === 'caught' || w.kind === 'runOut') check(fielder, 'Choose the fielder');
    if (fielder) {
      check(bowling.includes(fielder) && fielder !== striker && fielder !== nonStriker, `${fielder} cannot field now`);
    }
    if (w.kind === 'runOut' && w.swapEnds) swap(inn);
    const b = inn.batters[out]!;
    b.status = 'out';
    b.dismissal = {
      bowled: `b ${bowler}`,
      caught: `c ${fielder} b ${bowler}`,
      lbw: `lbw b ${bowler}`,
      runOut: `run out (${fielder})`,
      stumped: `st ${fielder} b ${bowler}`,
      hitWicket: `hit wicket b ${bowler}`,
    }[w.kind];
    inn.wickets += 1;
    if (w.kind !== 'runOut') figures.wickets += 1;
    leaveCrease(inn, out);
  }

  // Free hit follows a no-ball and lasts until a legal ball is bowled.
  if (d.extra === 'noBall') inn.freeHit = rules.freeHit;
  else if (legal) inn.freeHit = false;

  if (legal && over.legal === rules.ballsPerOver) {
    swap(inn);
    inn.lastOverBowler = bowler;
    inn.bowler = null;
  } else if (rules.maxOversPerBowler !== null && figures.balls >= rules.maxOversPerBowler * rules.ballsPerOver) {
    inn.bowler = null; // limit reached part-way through an over
  }
}

function finish(setup: MatchSetup, state: MatchState, inn: Innings) {
  if (Object.keys(inn.batters).length === 0) return;
  const squad = state.squads[inn.side];
  const waiting = squad.filter((p) => !inn.batters[p] || inn.batters[p]!.status === 'retiredHurt').length;
  const present = (inn.striker ? 1 : 0) + (inn.nonStriker ? 1 : 0);
  const allOut = present + waiting < 2; // the last batter cannot bat alone
  const first = state.innings[0]!;
  const chasing = state.innings.length === 2;
  const chased = chasing && inn.runs > first.runs;
  const oversDone = inn.legalBalls >= state.overs * setup.rules.ballsPerOver;
  if (!(allOut || chased || oversDone)) return;

  inn.complete = true;
  if (!chasing) return;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (chased) state.result = `Team ${inn.side} won by ${plural(squad.length - 1 - inn.wickets, 'wicket')}`;
  else if (inn.runs === first.runs) state.result = 'Match tied';
  else state.result = `Team ${first.side} won by ${plural(first.runs - inn.runs, 'run')}`;
}
