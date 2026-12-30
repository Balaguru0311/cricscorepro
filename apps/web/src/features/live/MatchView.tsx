import { useState } from 'react';
import type { SavedMatch } from '../../db/matches';
import { summary } from '../matches/summary';
import { Scorecard } from '../scoring/Scorecard';
import { ScorePanel } from '../scoring/ScorePanel';
import { secondary } from '../setup/ui';
import { useLiveMatch } from './useLiveMatch';

/** Someone else's data: if it cannot be read, say so rather than break the screen. */
function read(match: SavedMatch) {
  try {
    return summary(match);
  } catch {
    return null;
  }
}

export function MatchView({ id }: { id: string }) {
  const { match, gone, connected } = useLiveMatch(id);
  const [tab, setTab] = useState<'score' | 'card'>('score');

  if (gone) return <p className="text-sm text-slate-400">This match is no longer shown.</p>;
  if (!match) return <p className="text-sm text-slate-400">Loading… this needs a network connection.</p>;
  const s = read(match);
  if (!s) return <p className="text-sm text-slate-400">This match cannot be shown.</p>;
  const { teams, rules, venue } = match.draft;

  return (
    <div className="space-y-3">
      <div>
        <p className="font-bold">{s.title}</p>
        {venue && <p className="text-xs text-slate-400">{venue}</p>}
      </div>
      {s.result ? (
        <p className="rounded-xl bg-emerald-500 p-3 text-center font-bold text-slate-950">{s.result}</p>
      ) : (
        <p className="text-xs text-slate-400">{connected ? '● Updating live' : '○ Checking every 15 seconds'}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(['score', 'card'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={tab === t ? `${secondary} border-emerald-500 text-emerald-400` : secondary} onClick={() => setTab(t)}>
            {t === 'score' ? 'Score' : 'Scorecard'}
          </button>
        ))}
      </div>
      {tab === 'card' ? (
        <Scorecard state={s.state} teams={teams} perOver={rules.ballsPerOver} />
      ) : (
        <>
          {s.scores.length > 1 && <p className="text-sm text-slate-400">{s.scores[0]}</p>}
          <ScorePanel state={s.state} teams={teams} perOver={rules.ballsPerOver} />
        </>
      )}
    </div>
  );
}
