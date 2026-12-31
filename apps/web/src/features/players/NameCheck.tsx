import { secondary } from '../setup/ui';
import { checkName, freeNames, type Links } from './names';

export interface Question {
  typed: string;
  /** Set when the name is taken; otherwise `alike` lists the near ones. */
  same: string | null;
  alike: string[];
  /** After "No" to a taken name: pick a different one. */
  different: boolean;
}

export function question(typed: string, people: string[], links: Links): Question | null {
  const { same, alike } = checkName(typed, people, links);
  return same || alike.length ? { typed, same, alike, different: false } : null;
}

/** Asks whether a typed name is someone already known, so nobody gets two records. */
export function NameCheck({ q, people, links, onUse, onNew, onDifferent, onCancel }: {
  q: Question;
  people: string[];
  links: Links;
  /** Use this player. */
  onUse: (name: string) => void;
  /** A new person under this name. */
  onNew: (name: string) => void;
  onDifferent: () => void;
  onCancel: () => void;
}) {
  return (
    <div role="alertdialog" aria-label="Check the player name" className="space-y-2 rounded-xl border border-amber-500/40 p-3 text-sm">
      {q.different ? (
        <>
          <p>Another person needs a different name. Type initials or a nickname above, or use one of these.</p>
          <div className="flex flex-wrap gap-2">
            {freeNames(q.typed, people, links).map((name) => (
              <button key={name} type="button" className={secondary} onClick={() => onNew(name)}>{name}</button>
            ))}
          </div>
        </>
      ) : q.same ? (
        <>
          <p><b>{q.same}</b> is already in your players. Same person?</p>
          <div className="flex gap-2">
            <button type="button" className={secondary} onClick={() => onUse(q.same!)}>Yes, same person</button>
            <button type="button" className={secondary} onClick={onDifferent}>No</button>
          </div>
        </>
      ) : (
        <>
          <p><b>{q.typed}</b> looks like a player you already have. Is it one of these?</p>
          <div className="flex flex-wrap gap-2">
            {q.alike.map((name) => (
              <button key={name} type="button" className={secondary} onClick={() => onUse(name)}>Yes, {name}</button>
            ))}
            <button type="button" className={secondary} onClick={() => onNew(q.typed)}>No, a new player</button>
          </div>
        </>
      )}
      <button type="button" className="text-xs text-slate-400" onClick={onCancel}>Cancel</button>
    </div>
  );
}
