import { useEffect, useState } from 'react';
import type { SavedMatch } from './db/matches';
import { HistoryScreen } from './features/matches/HistoryScreen';
import { LiveScreen } from './features/live/LiveScreen';
import { PlayersScreen } from './features/players/PlayersScreen';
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
  ready: ['Live match', null],
} as const;

const tabs = [['match', 'Match'], ['live', 'Live'], ['players', 'Players'], ['history', 'History']] as const;
type Tab = (typeof tabs)[number][0];

export function App() {
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [tab, setTab] = useState<Tab>('match');
  const load = useMatchStore((s) => s.load);
  useEffect(() => saveDraft(draft), [draft]);
  const [title, Setup] = screens[draft.step];
  const currentId = draft.step === 'ready' ? draft.id : '';
  useAutoSync(currentId);

  const resume = (match: SavedMatch) => {
    load(match.events);
    setDraft(match.draft);
    setTab('match');
  };

  return (
    <div className="min-h-screen bg-slate-950 p-3 text-slate-100">
      <main className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <header className="space-y-3">
          <div>
            <h1 className="text-lg font-bold text-emerald-400">CricScore Pro</h1>
            <p className="text-xs text-slate-400">{tab === 'match' ? title : { live: 'Live and results', players: 'Players and statistics', history: 'Match history' }[tab]}</p>
          </div>
          <nav className="grid grid-cols-4 gap-2">
            {tabs.map(([key, label]) => (
              <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} className={`rounded-xl border px-3 py-2 text-xs font-semibold ${tab === key ? 'border-emerald-500 text-emerald-400' : 'border-slate-700'}`} onClick={() => setTab(key)}>
                {label}
              </button>
            ))}
          </nav>
        </header>
        {tab === 'history' && <HistoryScreen currentId={currentId} onResume={resume} />}
        {tab === 'live' && <LiveScreen onResume={resume} />}
        {tab === 'players' && <PlayersScreen />}
        {tab === 'match' &&
          (Setup ? <Setup draft={draft} onChange={setDraft} /> : <ScoreScreen draft={draft} onChange={setDraft} onResume={resume} />)}
      </main>
    </div>
  );
}
