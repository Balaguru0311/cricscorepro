import { useEffect, useState } from 'react';
import { deleteMatch, listMatches, saveMatch, type SavedMatch } from '../../db/matches';
import { Scorecard } from '../scoring/Scorecard';
import { lockCode } from '../../online/locks';
import { Account } from '../../online/Account';
import { startedAt } from '../setup/draft';
import { ErrorNote, secondary } from '../setup/ui';
import { summary } from './summary';

export function HistoryScreen({ currentId, onResume }: { currentId: string; onResume: (match: SavedMatch) => void }) {
  const [matches, setMatches] = useState<SavedMatch[] | null>(null);
  const [viewing, setViewing] = useState<SavedMatch | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    const reload = () => setVersion((v) => v + 1);
    window.addEventListener('matches-downloaded', reload);
    return () => window.removeEventListener('matches-downloaded', reload);
  }, []);

  // Reads the list on opening, after a delete and after a download.
  useEffect(() => {
    listMatches().then(setMatches, () => setError('This browser would not open the saved matches.'));
  }, [version]);

  const remove = (match: SavedMatch) => {
    if (!window.confirm('Delete this match for good?')) return;
    void deleteMatch(match.id).then(() => setVersion((v) => v + 1));
  };

  const togglePublic = (match: SavedMatch) => {
    const draft = { ...match.draft, isPublic: match.draft.isPublic === false };
    void saveMatch({ id: match.id, updatedAt: Date.now(), draft, events: match.events }).then(() => setVersion((v) => v + 1));
  };

  if (viewing) {
    const s = summary(viewing);
    return (
      <div className="space-y-3">
        <button type="button" className={secondary} onClick={() => setViewing(null)}>Back to history</button>
        <p className="text-sm font-bold">{s.result ?? 'Not finished'}</p>
        <Scorecard state={s.state} teams={viewing.draft.teams} perOver={viewing.draft.rules.ballsPerOver} />
      </div>
    );
  }

  if (error) return <ErrorNote message={error} />;
  if (!matches) return <p className="text-sm text-slate-400">Loading…</p>;
  return (
    <div className="space-y-3">
      <Account currentId={currentId} />
      {!matches.length && <p className="text-sm text-slate-400">No matches yet. A match appears here once it starts.</p>}
    <ul className="space-y-3">
      {matches.map((match) => {
        const s = summary(match);
        const current = match.id === currentId;
        return (
          <li key={match.id} className="space-y-1 rounded-xl border border-slate-800 bg-slate-800/40 p-3 text-sm">
            <p className="font-bold">{s.title}</p>
            <p className="text-xs text-slate-400">
              {new Date(startedAt(match.id)).toLocaleDateString()}
              {match.draft.tournament && ` · ${match.draft.tournament}`}
              {match.draft.venue && ` · ${match.draft.venue}`}
            </p>
            {s.scores.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p className="text-emerald-400">{s.result ?? (current ? 'Being scored now' : 'Not finished')}</p>
            {match.draft.isPublic === false && <p className="text-xs text-amber-400">Private</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className={secondary} onClick={() => setViewing(match)}>Scorecard</button>
              {!current && !s.result && (
                <button type="button" className={secondary} onClick={() => onResume(match)}>Resume</button>
              )}
              {!current && lockCode(match.id) === null && (
                <button type="button" className={secondary} onClick={() => togglePublic(match)}>
                  {match.draft.isPublic === false ? 'Make public' : 'Make private'}
                </button>
              )}
              {!current && (
                <button type="button" className={`${secondary} text-red-400`} onClick={() => remove(match)}>Delete</button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
    </div>
  );
}
