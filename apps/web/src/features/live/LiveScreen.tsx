import { useEffect, useState } from 'react';
import type { SavedMatch } from '../../db/matches';
import { secondary } from '../setup/ui';
import { MatchView } from './MatchView';
import { listPublic, type Headline, type Kind } from './publicApi';
import { TakeOver } from './TakeOver';

const REFRESH = 30_000;

function MatchList({ kind, onOpen }: { kind: Kind; onOpen: (id: string) => void }) {
  const [matches, setMatches] = useState<Headline[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    const load = () =>
      listPublic(kind).then(
        (list) => {
          if (gone) return;
          setMatches(list);
          setFailed(false);
        },
        () => {
          if (!gone) setFailed(true);
        },
      );
    void load();
    const timer = kind === 'live' ? window.setInterval(() => void load(), REFRESH) : undefined;
    return () => {
      gone = true;
      window.clearInterval(timer);
    };
  }, [kind]);

  if (failed && !matches) return <p className="text-sm text-amber-400">Could not load. Check the network and try again.</p>;
  if (!matches) return <p className="text-sm text-slate-400">Loading…</p>;
  if (!matches.length) {
    return <p className="text-sm text-slate-400">{kind === 'live' ? 'No matches are being played right now.' : 'No finished matches yet.'}</p>;
  }
  return (
    <ul className="space-y-3">
      {matches.map((m) => (
        <li key={m.id}>
          <button type="button" className="w-full space-y-1 rounded-xl border border-slate-800 bg-slate-800/40 p-3 text-left text-sm hover:border-emerald-500" onClick={() => onOpen(m.id)}>
            <span className="block font-bold">{m.teams.join(' v ')}</span>
            {m.venue && <span className="block text-xs text-slate-400">{m.venue}</span>}
            {m.scores.map((line) => (
              <span key={line} className="block">{line}</span>
            ))}
            {m.result && <span className="block text-emerald-400">{m.result}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function LiveScreen({ onResume }: { onResume: (match: SavedMatch) => void }) {
  const [kind, setKind] = useState<Kind>('live');
  const [viewing, setViewing] = useState<string | null>(null);

  if (viewing) {
    return (
      <div className="space-y-3">
        <button type="button" className={secondary} onClick={() => setViewing(null)}>Back to list</button>
        <MatchView id={viewing} />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {(['live', 'done'] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? `${secondary} border-emerald-500 text-emerald-400` : secondary} onClick={() => setKind(k)}>
            {k === 'live' ? 'Live' : 'Results'}
          </button>
        ))}
      </div>
      <MatchList key={kind} kind={kind} onOpen={setViewing} />
      <TakeOver onResume={onResume} />
    </div>
  );
}
