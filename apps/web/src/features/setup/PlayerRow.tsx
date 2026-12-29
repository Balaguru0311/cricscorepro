import { useState, type FormEvent, type ReactNode } from 'react';
import { IconButton, input } from './ui';

/** A player's name with edit and remove icons. `onRename` returns false to keep editing. */
export function PlayerRow({ name, onRename, onRemove, children }: {
  name: string;
  onRename: (next: string) => boolean;
  onRemove: () => void;
  children?: ReactNode;
}) {
  const [text, setText] = useState<string | null>(null);

  if (text !== null) {
    const save = (e: FormEvent) => {
      e.preventDefault();
      if (onRename(text)) setText(null);
    };
    return (
      <form onSubmit={save} className="space-y-1">
        <input autoFocus aria-label={`New name for ${name}`} className={input} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex gap-3 text-xs">
          <button type="submit" className="font-bold text-emerald-400">Save</button>
          <button type="button" className="text-slate-400" onClick={() => setText(null)}>Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-0.5 text-sm">
      <span className="block truncate">{name}</span>
      <div className="flex justify-end gap-1 border-b border-slate-700/60 pb-1">
        <IconButton icon="edit" label={`Edit ${name}`} onClick={() => setText(name)} />
        {children}
        <IconButton icon="remove" label={`Remove ${name}`} onClick={onRemove} />
      </div>
    </div>
  );
}
