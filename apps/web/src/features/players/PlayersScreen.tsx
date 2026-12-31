import { useState, type FormEvent } from 'react';
import { ErrorNote, Field, input, secondary } from '../setup/ui';
import { namesIn } from './directory';
import { changeLinks } from './links';
import { currentName, nameKey, personKey, relink, separate } from './names';
import { battingAverage, battingRate, bowlingAverage, dayOf, economy, inFilter, playerStats, type Filter, type PlayerStats } from './stats';
import { usePlayers } from './usePlayers';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Figures({ title, items }: { title: string; items: [string, string | number][] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold text-emerald-400">{title}</h3>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {items.map(([label, value]) => (
          <div key={label} className="rounded-xl bg-slate-800 p-2">
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Profile({ name, stats, players, onDone }: {
  name: string;
  stats: PlayerStats | undefined;
  players: ReturnType<typeof usePlayers>;
  onDone: (name: string | null) => void;
}) {
  const { matches, links, people } = players;
  const [text, setText] = useState(name);
  const [other, setOther] = useState('');
  const [error, setError] = useState<string | null>(null);
  const key = nameKey(name);
  const spellings = [...new Set(matches.flatMap(namesIn))].filter((s) => personKey(s, links) === key && nameKey(s) !== key);

  const rename = (e: FormEvent) => {
    e.preventDefault();
    const to = text.trim().replace(/\s+/g, ' ');
    if (!to) return setError('Enter a name.');
    if (people.some((p) => nameKey(p) !== key && nameKey(p) === personKey(to, links))) {
      return setError(`${to} is already another player. To join the two, use Merge.`);
    }
    setError(null);
    changeLinks(relink(links, name, to, Date.now()));
    onDone(to);
  };

  const merge = () => {
    const otherKey = nameKey(other);
    const together = matches.some((m) => {
      const keys = namesIn(m).map((s) => personKey(s, links));
      return keys.includes(key) && keys.includes(otherKey);
    });
    if (together) return setError(`${name} and ${other} played in the same match, so they are different people.`);
    if (!window.confirm(`Count everything by ${other} as ${name}?`)) return;
    setError(null);
    changeLinks(relink(links, other, name, Date.now()));
    setOther('');
  };

  return (
    <div className="space-y-4 text-sm">
      <button type="button" className={secondary} onClick={() => onDone(null)}>Back to players</button>
      <h2 className="text-lg font-bold">{name}</h2>
      {stats ? (
        <>
          <Figures
            title="Batting"
            items={[
              ['Matches', stats.matches], ['Innings', stats.innings], ['Not out', stats.notOuts],
              ['Runs', stats.runs], ['Highest', stats.innings ? `${stats.best}${stats.bestNotOut ? '*' : ''}` : '–'], ['Average', battingAverage(stats)],
              ['Strike rate', battingRate(stats)], ['Fours', stats.fours], ['Sixes', stats.sixes],
            ]}
          />
          <Figures
            title="Bowling"
            items={[
              ['Balls', stats.bowled], ['Runs', stats.conceded], ['Wickets', stats.wickets],
              ['Best', stats.bowled ? `${stats.bestWickets}/${stats.bestRuns}` : '–'], ['Average', bowlingAverage(stats)], ['Economy', economy(stats)],
            ]}
          />
        </>
      ) : (
        <p className="text-slate-400">No finished match for this filter.</p>
      )}

      <form onSubmit={rename} className="space-y-2">
        <Field label="Name">
          <input className={input} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <button type="submit" className={secondary}>Rename</button>
      </form>

      <div className="space-y-2">
        <Field label="Same person entered twice? Merge into this one">
          <select className={input} value={other} onChange={(e) => setOther(e.target.value)}>
            <option value="">Choose the other name</option>
            {people.filter((p) => nameKey(p) !== key).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </Field>
        <button type="button" className={secondary} disabled={!other} onClick={merge}>Merge</button>
      </div>

      {spellings.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-slate-400">Also counted here</p>
          {spellings.map((s) => (
            <div key={s} className="flex items-center gap-2">
              <span className="flex-1">{s}</span>
              <button type="button" className={secondary} onClick={() => changeLinks(separate(links, s, Date.now()))}>Separate</button>
            </div>
          ))}
        </div>
      )}
      <ErrorNote message={error} />
    </div>
  );
}

export function PlayersScreen() {
  const players = usePlayers();
  const { matches, links, people } = players;
  const [filter, setFilter] = useState<Filter>({ by: 'all', value: '' });
  const [viewing, setViewing] = useState<string | null>(null);

  const tournaments = [...new Map(matches.map((m) => m.draft.tournament).filter((t): t is string => !!t).map((t) => [nameKey(t), t])).values()];
  const stats = playerStats(matches.filter((m) => inFilter(m, filter)), links);
  // With no filter, show everyone, even before their first finished match.
  const rows = filter.by === 'all'
    ? [...stats.map((s) => s.name), ...people.filter((p) => !stats.some((s) => nameKey(s.name) === nameKey(p)))]
    : stats.map((s) => s.name);
  const statsFor = (name: string) => stats.find((s) => nameKey(s.name) === nameKey(name));

  const choose = (by: Filter['by']) => {
    const today = dayOf(Date.now());
    const value = by === 'day' ? today : by === 'month' ? today.slice(0, 7) : by === 'tournament' ? (tournaments[0] ?? '') : '';
    setFilter({ by, value });
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Show statistics for" className={input} value={filter.by} onChange={(e) => choose(e.target.value as Filter['by'])}>
          <option value="all">All time</option>
          <option value="day">One day</option>
          <option value="month">One month</option>
          <option value="tournament">Tournament</option>
        </select>
        {(filter.by === 'day' || filter.by === 'month') && (
          <input aria-label={filter.by === 'day' ? 'Day' : 'Month'} type={filter.by === 'day' ? 'date' : 'month'} className={input} value={filter.value} onChange={(e) => setFilter({ by: filter.by, value: e.target.value })} />
        )}
        {filter.by === 'tournament' && (
          <select aria-label="Tournament" className={input} value={filter.value} onChange={(e) => setFilter({ by: 'tournament', value: e.target.value })}>
            {!tournaments.length && <option value="">No tournament yet</option>}
            {tournaments.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        )}
      </div>

      {viewing ? (
        <Profile key={viewing} name={currentName(viewing, links)} stats={statsFor(currentName(viewing, links))} players={players} onDone={setViewing} />
      ) : (
        <>
          <p className="text-xs text-slate-400">Finished matches that you started.</p>
          {!rows.length && <p className="text-sm text-slate-400">No players to show.</p>}
          <ul className="space-y-2">
            {rows.map((name) => {
              const s = statsFor(name);
              return (
                <li key={name}>
                  <button type="button" className="w-full rounded-xl border border-slate-800 bg-slate-800/40 p-3 text-left text-sm hover:border-emerald-500" onClick={() => setViewing(name)}>
                    <span className="block font-bold">{name}</span>
                    <span className="block text-xs text-slate-400">
                      {s ? `${count(s.matches, 'match', 'matches')} · ${count(s.runs, 'run', 'runs')} · ${count(s.wickets, 'wicket', 'wickets')}` : 'No finished match yet'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
