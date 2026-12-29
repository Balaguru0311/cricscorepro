// Pop-ups for a ball that needs more than one tap.
import { useState } from 'react';
import type { Delivery, MatchRules, WicketKind } from '@cricscore/engine';
import { ErrorNote, Field, input, primary } from '../setup/ui';
import { Choices, Sheet } from './Sheet';

export type Send = (ball: Delivery) => string | null;

interface SheetProps {
  rules: MatchRules;
  send: Send;
  onClose: () => void;
}

export type ExtraKind = 'wide' | 'noBall' | 'bye' | 'legBye';

const titles: Record<ExtraKind, string> = { wide: 'Wide', noBall: 'No-ball', bye: 'Byes', legBye: 'Leg byes' };

export function ExtraSheet({ kind, rules, send, onClose, batters, fielders }: SheetProps & {
  kind: ExtraKind;
  batters: [string, string]; // striker, non-striker
  fielders: string[];
}) {
  const [runOut, setRunOut] = useState(false);
  const [out, setOut] = useState(batters[0]);
  const [fielder, setFielder] = useState('');
  const [runs, setRuns] = useState(kind === 'bye' || kind === 'legBye' ? 1 : 0);
  const [as, setAs] = useState<'bat' | 'bye' | 'legBye'>('bat');
  const [error, setError] = useState<string | null>(null);
  const counts =
    kind === 'wide' ? [0, 1, 2, 3, 4] : kind === 'noBall' ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
  const penalty = kind === 'wide' ? 1 : kind === 'noBall' ? rules.noBallRuns : 0;

  const sources: ['bat' | 'bye' | 'legBye', string][] = [['bat', 'Off the bat']];
  if (rules.byes) sources.push(['bye', 'Byes']);
  if (rules.legByes) sources.push(['legBye', 'Leg byes']);

  const save = () => {
    const problem = send({
      type: 'delivery',
      extra: kind,
      runs,
      noBallRunsAs: kind === 'noBall' ? as : undefined,
      wicket: runOut ? { kind: 'runOut', out, fielder: fielder || undefined } : undefined,
    });
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Sheet title={titles[kind]} onClose={onClose}>
      <Choices label={penalty ? 'Runs taken, not counting the penalty' : 'Runs'} options={counts.map((n) => [n, String(n)])} value={runs} onPick={setRuns} />
      {kind === 'noBall' && runs > 0 && sources.length > 1 && <Choices label="Scored as" options={sources} value={as} onPick={setAs} />}
      <Choices label="Wicket" options={[['no', 'None'], ['yes', 'Run out']]} value={runOut ? 'yes' : 'no'} onPick={(v) => { setRunOut(v === 'yes'); setError(null); }} />
      {runOut && (
        <>
          <Choices label="Who is out" options={batters.map((b) => [b, b])} value={out} onPick={setOut} />
          <Field label="Fielder">
            <select className={input} value={fielder} onChange={(e) => setFielder(e.target.value)}>
              <option value="">Choose a player</option>
              {fielders.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </Field>
        </>
      )}
      <ErrorNote message={error} />
      <button type="button" className={primary} onClick={save}>Add {penalty + runs} to the score{runOut && ' and wicket'}</button>
    </Sheet>
  );
}

const kindNames: Record<WicketKind, string> = {
  bowled: 'Bowled', caught: 'Caught', lbw: 'LBW', runOut: 'Run out', stumped: 'Stumped', hitWicket: 'Hit wicket',
};

type Ball = 'normal' | ExtraKind;

export function WicketSheet({ rules, send, onClose, wide, freeHit, batters, fielders }: SheetProps & {
  wide: boolean; // opened from the WD+W button
  freeHit: boolean;
  batters: [string, string]; // striker, non-striker
  fielders: string[];
}) {
  let kinds: WicketKind[] = wide ? ['stumped', 'hitWicket'] : ['bowled', 'caught', 'lbw', 'runOut', 'stumped', 'hitWicket'];
  if (wide && rules.wideExtraRuns) kinds.push('runOut');
  kinds = kinds.filter((k) => (k !== 'lbw' || rules.lbw) && (k !== 'hitWicket' || rules.hitWicket) && (!freeHit || k === 'runOut' || wide));

  const [kind, setKind] = useState<WicketKind>(kinds[0] ?? 'runOut');
  const [ball, setBall] = useState<Ball>('normal');
  const [runs, setRuns] = useState(0);
  const [out, setOut] = useState(batters[0]);
  const [fielder, setFielder] = useState('');
  const [error, setError] = useState<string | null>(null);

  const runOut = kind === 'runOut';
  const balls: [Ball, string][] = [['normal', 'Normal'], ['noBall', 'No-ball']];
  if (rules.wideExtraRuns) balls.push(['wide', 'Wide']);
  if (rules.byes) balls.push(['bye', 'Bye']);
  if (rules.legByes) balls.push(['legBye', 'Leg bye']);

  const save = () => {
    const extra = wide ? 'wide' : runOut && ball !== 'normal' ? ball : undefined;
    const needsFielder = kind === 'caught' || runOut;
    const problem = send({
      type: 'delivery',
      extra,
      runs: runOut ? runs : 0,
      wicket: { kind, out: runOut ? out : undefined, fielder: needsFielder ? fielder || undefined : undefined },
    });
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Sheet title={wide ? 'Wide and wicket' : 'Wicket'} onClose={onClose}>
      <Choices label="How" options={kinds.map((k) => [k, kindNames[k]])} value={kind} onPick={(k) => { setKind(k); setError(null); }} />
      {runOut && (
        <>
          <Choices label="Who is out" options={batters.map((b) => [b, b])} value={out} onPick={setOut} />
          <Choices label="Runs completed" options={[0, 1, 2, 3].map((n) => [n, String(n)])} value={runs} onPick={setRuns} />
          {!wide && <Choices label="Delivery" options={balls} value={ball} onPick={setBall} />}
        </>
      )}
      {(kind === 'caught' || runOut) && (
        <Field label={runOut ? 'Fielder' : 'Caught by'}>
          <select className={input} value={fielder} onChange={(e) => setFielder(e.target.value)}>
            <option value="">Choose a player</option>
            {fielders.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </Field>
      )}
      <ErrorNote message={error} />
      <button type="button" className={primary} onClick={save}>Record wicket</button>
    </Sheet>
  );
}

export function OverthrowSheet({ rules, send, onClose, batters, fielders }: SheetProps & {
  batters: [string, string]; // striker, non-striker
  fielders: string[];
}) {
  const [ran, setRan] = useState(1);
  const [thrown, setThrown] = useState(4);
  const [as, setAs] = useState<'bat' | 'bye' | 'legBye'>('bat');
  const [runOut, setRunOut] = useState(false);
  const [out, setOut] = useState(batters[0]);
  const [fielder, setFielder] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sources: ['bat' | 'bye' | 'legBye', string][] = [['bat', 'Off the bat']];
  if (rules.byes) sources.push(['bye', 'Byes']);
  if (rules.legByes) sources.push(['legBye', 'Leg byes']);

  const save = () => {
    const problem = send({
      type: 'delivery',
      runs: ran + thrown,
      overthrow: thrown,
      extra: as === 'bat' ? undefined : as,
      wicket: runOut ? { kind: 'runOut', out, fielder: fielder || undefined } : undefined,
    });
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Sheet title="Overthrow" onClose={onClose}>
      <Choices label="Runs completed before the overthrow" options={[0, 1, 2, 3].map((n) => [n, String(n)])} value={ran} onPick={setRan} />
      <Choices label="Runs from the overthrow" options={[[1, '1'], [2, '2'], [3, '3'], [4, '4 (boundary)']]} value={thrown} onPick={setThrown} />
      {sources.length > 1 && <Choices label="Scored as" options={sources} value={as} onPick={setAs} />}
      <Choices label="Wicket" options={[['no', 'None'], ['yes', 'Run out']]} value={runOut ? 'yes' : 'no'} onPick={(v) => { setRunOut(v === 'yes'); setError(null); }} />
      {runOut && (
        <>
          <Choices label="Who is out" options={batters.map((b) => [b, b])} value={out} onPick={setOut} />
          <Field label="Fielder">
            <select className={input} value={fielder} onChange={(e) => setFielder(e.target.value)}>
              <option value="">Choose a player</option>
              {fielders.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </Field>
        </>
      )}
      <ErrorNote message={error} />
      <button type="button" className={primary} onClick={save}>Add {ran + thrown} to the score{runOut && ' and wicket'}</button>
    </Sheet>
  );
}
