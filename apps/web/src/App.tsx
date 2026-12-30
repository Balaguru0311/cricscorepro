import { useEffect, useState } from 'react';
import type { SavedMatch } from './db/matches';
import { HistoryScreen } from './features/matches/HistoryScreen';
import { ScoreScreen } from './features/scoring/ScoreScreen';
import { DetailsStep } from './features/setup/DetailsStep';
import type { Draft } from './features/setup/draft';
import { OpenersStep } from './features/setup/OpenersStep';
import { SquadStep } from './features/setup/SquadStep';
import { loadDraft, saveDraft } from './features/setup/storage';
import { useAutoSync } from './online/useAutoSync';
import { useMatchStore } from './store/matchStore';

const screens = {
  details: ['Match details', DetailsStep],
  squads: ['Team squads', SquadStep],
  openers: ['Opening players', OpenersStep],
  ready: ['Live match', ScoreScreen],
} as const;

export function App() {
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [history, setHistory] = useState(false);
  const load = useMatchStore((s) => s.load);
  useEffect(() => saveDraft(draft), [draft]);
  const [title, Screen] = screens[draft.step];
  const currentId = draft.step === 'ready' ? draft.id : '';
  useAutoSync(currentId);

  const resume = (match: SavedMatch) => {
    load(match.events);
    setDraft(match.draft);
    setHistory(false);
  };

  return (
    <div className="min-h-screen bg-slate-950 p-3 text-slate-100">
      <main className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <header className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-emerald-400">CricScore Pro</h1>
            <p className="text-xs text-slate-400">{history ? 'Match history' : title}</p>
          </div>
          <button type="button" className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold" onClick={() => setHistory(!history)}>
            {history ? 'Back to match' : 'History'}
          </button>
        </header>
        {history ? (
          <HistoryScreen currentId={currentId} onResume={resume} />
        ) : (
          <Screen draft={draft} onChange={setDraft} />
        )}
      </main>
    </div>
  );
}
