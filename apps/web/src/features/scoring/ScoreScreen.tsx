import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { replay, type Delivery, type MatchEvent } from '@cricscore/engine';
import { deleteMatch, saveMatch, type SavedMatch } from '../../db/matches';
import { useMatchStore } from '../../store/matchStore';
import { newDraft, newId, openersEvent, otherSide, toMatchSetup } from '../setup/draft';
import { checkScorer, handOver } from '../../online/handover';
import { lockCode, watchLocks } from '../../online/locks';
import { OnlineStatus } from '../../online/OnlineStatus';
import type { StepProps } from '../setup/types';
import { ErrorNote, primary, secondary } from '../setup/ui';
import { ExtraSheet, OverthrowSheet, WicketSheet, type ExtraKind } from './BallSheets';
import { currentInnings, nextNeed, refusal, withTeamNames } from './model';
import { HandedOver } from './HandedOver';
import { AddPlayerSheet, OversSheet, PickPlayer } from './PlayerSheets';
import { Scorecard } from './Scorecard';
import { ScorePanel } from './ScorePanel';
import { SecondInnings } from './SecondInnings';
import { Sheet } from './Sheet';

type Open =
  | { name: 'extra'; kind: ExtraKind }
  | { name: 'wicket'; wide: boolean }
  | { name: 'overthrow' | 'more' | 'bowler' | 'keeper' | 'retire' | 'addPlayer' | 'overs' }
  | null;

const runButton = 'rounded-xl bg-slate-800 py-4 text-lg font-bold hover:bg-slate-700';

export function ScoreScreen({ draft, onChange, onResume }: StepProps & { onResume: (match: SavedMatch) => void }) {
  const { events, add, undo, clear } = useMatchStore();
  const [open, setOpen] = useState<Open>(null);
  const [tab, setTab] = useState<'score' | 'card'>('score');
  const [error, setError] = useState<string | null>(null);
  const locked = useSyncExternalStore(watchLocks, () => lockCode(draft.id));

  const setup = useMemo(() => toMatchSetup(draft), [draft]);
  const state = useMemo(() => replay(setup, [openersEvent(draft), ...events]), [setup, draft, events]);
  const inn = currentInnings(state);
  const need = nextNeed(state);
  const { rules } = setup;
  const batting = state.squads[inn.side];
  const bowling = state.squads[otherSide(inn.side)];

  // A match started before history existed has no id yet.
  useEffect(() => {
    if (!draft.id) onChange({ ...draft, id: newId() });
  }, [draft, onChange]);

  // Keep the history copy up to date after every change.
  useEffect(() => {
    if (!draft.id) return;
    saveMatch({ id: draft.id, updatedAt: Date.now(), draft, events }).catch(() => {
      setError('Could not save this match to history.');
    });
  }, [draft, events]);

  useEffect(() => {
    if (draft.id) void checkScorer(draft.id);
  }, [draft.id]);

  const why = (event: MatchEvent) => refusal(setup, state, event);
  /** Every change to the match goes through here. Returns the reason if refused. */
  const send = (event: MatchEvent) => {
    const problem = why(event);
    setError(problem);
    if (!problem) add(event);
    return problem;
  };
  const pick = (event: MatchEvent) => {
    send(event);
    setOpen(null);
  };
  const run = (runs: number) => send({ type: 'delivery', runs });
  const close = () => {
    setOpen(null);
    setError(null);
  };

  const undoLast = () => {
    setError(null);
    setOpen(null);
    if (events.length) undo();
    else {
      // Back to the openers: nothing has been bowled, so drop it from history.
      void deleteMatch(draft.id);
      onChange({ ...draft, step: 'openers' });
    }
  };

  const newMatch = () => {
    if (!window.confirm('Start a new match? This one stays in History.')) return;
    clear();
    onChange(newDraft());
  };

  const pickVisibility = () => {
    setOpen(null);
    onChange({ ...draft, isPublic: draft.isPublic === false });
  };

  const passOn = () => {
    setOpen(null);
    setError(null);
    handOver(draft.id).catch((problem: unknown) => {
      setError(problem instanceof Error ? problem.message : 'Could not hand over.');
    });
  };

  if (locked !== null) {
    return (
      <div className="space-y-3">
        <ScorePanel state={state} teams={draft.teams} perOver={rules.ballsPerOver} />
        <HandedOver id={draft.id} code={locked} onResume={onResume} />
        <button type="button" className={`${secondary} w-full`} onClick={newMatch}>Start a new match</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {(['score', 'card'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={tab === t ? `${secondary} border-emerald-500 text-emerald-400` : secondary} onClick={() => setTab(t)}>
            {t === 'score' ? 'Scoring' : 'Scorecard'}
          </button>
        ))}
      </div>

      {state.result && <p className="rounded-xl bg-emerald-500 p-3 text-center font-bold text-slate-950">{withTeamNames(state.result, draft.teams)}</p>}

      {tab === 'card' ? (
        <Scorecard state={state} teams={draft.teams} perOver={rules.ballsPerOver} />
      ) : (
        <>
          <ScorePanel state={state} teams={draft.teams} perOver={rules.ballsPerOver} />
          <ErrorNote message={open ? null : error} />

          {need === 'secondInnings' && (
            <SecondInnings state={state} teams={draft.teams} why={why} onStart={(openers) => send({ type: 'openers', ...openers })} />
          )}
          {need === 'bowler' && !open && (
            <button type="button" className={primary} onClick={() => setOpen({ name: 'bowler' })}>Choose the next bowler</button>
          )}
          {need === 'batter' && !open && (
            <p className="text-sm text-amber-400">Waiting for the next batter.</p>
          )}

          {need === 'ball' && (
            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3, 4, 6].map((n) => (
                <button key={n} type="button" className={runButton} onClick={() => run(n)}>{n}</button>
              ))}
              <button type="button" className={`${runButton} text-red-400`} onClick={() => setOpen({ name: 'wicket', wide: false })}>OUT</button>
              <button
                type="button"
                className={`${runButton} text-amber-400`}
                onClick={() => (rules.wideExtraRuns ? setOpen({ name: 'extra', kind: 'wide' }) : send({ type: 'delivery', runs: 0, extra: 'wide' }))}
              >
                WD
              </button>
              <button type="button" className={`${runButton} text-amber-400`} onClick={() => setOpen({ name: 'wicket', wide: true })}>WD+W</button>
              <button type="button" className={`${runButton} text-amber-400`} onClick={() => setOpen({ name: 'extra', kind: 'noBall' })}>NB</button>
              {rules.overthrows && <button type="button" className={runButton} onClick={() => setOpen({ name: 'overthrow' })}>OT</button>}
              {rules.byes && <button type="button" className={runButton} onClick={() => setOpen({ name: 'extra', kind: 'bye' })}>B</button>}
              {rules.legByes && <button type="button" className={runButton} onClick={() => setOpen({ name: 'extra', kind: 'legBye' })}>LB</button>}
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={secondary} onClick={undoLast}>Undo</button>
        {state.result ? (
          <button type="button" className={secondary} onClick={newMatch}>New match</button>
        ) : (
          <button type="button" className={secondary} onClick={() => setOpen({ name: 'more' })}>More</button>
        )}
      </div>

      <OnlineStatus isPublic={draft.isPublic !== false} done={!!state.result} />

      {need === 'batter' && (
        <PickPlayer title="Next batter" players={batting.filter((p) => p !== inn.striker && p !== inn.nonStriker)} type="batterIn" why={why} onPick={pick}>
          <button type="button" className={secondary} onClick={undoLast}>Undo the last action</button>
        </PickPlayer>
      )}

      {open?.name === 'extra' && inn.striker && inn.nonStriker && (
        <ExtraSheet
          kind={open.kind}
          rules={rules}
          batters={[inn.striker, inn.nonStriker]}
          fielders={bowling.filter((p) => p !== inn.striker && p !== inn.nonStriker)}
          send={(b: Delivery) => send(b)}
          onClose={close}
        />
      )}
      {open?.name === 'overthrow' && inn.striker && inn.nonStriker && (
        <OverthrowSheet
          rules={rules}
          batters={[inn.striker, inn.nonStriker]}
          fielders={bowling.filter((p) => p !== inn.striker && p !== inn.nonStriker)}
          send={(b: Delivery) => send(b)}
          onClose={close}
        />
      )}
      {open?.name === 'wicket' && inn.striker && inn.nonStriker && (
        <WicketSheet
          wide={open.wide}
          freeHit={inn.freeHit}
          rules={rules}
          batters={[inn.striker, inn.nonStriker]}
          fielders={bowling.filter((p) => p !== inn.striker && p !== inn.nonStriker)}
          send={(b: Delivery) => send(b)}
          onClose={close}
        />
      )}
      {open?.name === 'bowler' && (
        <PickPlayer title="Choose bowler" players={bowling} type="bowler" why={why} onPick={pick} onClose={close}>
          <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'keeper' })}>Change wicket keeper</button>
          <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'addPlayer' })}>Add a late player</button>
        </PickPlayer>
      )}
      {open?.name === 'keeper' && <PickPlayer title="Choose wicket keeper" players={bowling} type="keeper" why={why} onPick={pick} onClose={close} />}
      {open?.name === 'retire' && (
        <Sheet title="Retire a batter" onClose={close}>
          {[inn.striker, inn.nonStriker].map((player) =>
            player ? (
              <div key={player} className="flex items-center gap-2">
                <span className="flex-1 text-sm">{player}</span>
                <button type="button" className={secondary} onClick={() => pick({ type: 'retire', player, kind: 'hurt' })}>Hurt</button>
                <button type="button" className={secondary} onClick={() => pick({ type: 'retire', player, kind: 'out' })}>Out</button>
              </div>
            ) : null,
          )}
        </Sheet>
      )}
      {open?.name === 'addPlayer' && <AddPlayerSheet teams={draft.teams} squads={state.squads} onAdd={send} onClose={close} />}
      {open?.name === 'overs' && <OversSheet overs={state.overs} why={why} onSave={send} onClose={close} />}
      {open?.name === 'more' && (
        <Sheet title="More" onClose={close}>
          {need === 'ball' && (
            <>
              <button type="button" className={`${secondary} w-full`} onClick={() => pick({ type: 'swapStrike' })}>Swap strike</button>
              <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'retire' })}>Retire a batter</button>
              <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'bowler' })}>Change bowler</button>
              <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'keeper' })}>Change wicket keeper</button>
            </>
          )}
          <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'addPlayer' })}>Add a late player</button>
          {state.innings.length === 1 && !inn.complete && (
            <button type="button" className={`${secondary} w-full`} onClick={() => setOpen({ name: 'overs' })}>Change overs</button>
          )}
          <button type="button" className={`${secondary} w-full`} onClick={() => pickVisibility()}>
            {draft.isPublic === false ? 'Show this match to everyone' : 'Make this match private'}
          </button>
          <button type="button" className={`${secondary} w-full`} onClick={passOn}>Hand over scoring</button>
          <button type="button" className={`${secondary} w-full text-red-400`} onClick={newMatch}>Leave this match and start a new one</button>
        </Sheet>
      )}
    </div>
  );
}
