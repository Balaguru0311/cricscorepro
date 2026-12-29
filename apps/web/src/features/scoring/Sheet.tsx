import type { ReactNode } from 'react';

/** A panel that slides over the bottom of the screen. */
export function Sheet({ title, onClose, children }: { title: string; onClose?: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-10 flex items-end justify-center bg-black/70">
      <div role="dialog" aria-label={title} className="max-h-[85vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-2xl border border-slate-700 bg-slate-900 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">{title}</h3>
          {onClose && (
            <button type="button" className="text-sm text-slate-400" onClick={onClose}>Close</button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Choices<T extends string | number>({ label, options, value, onPick }: {
  label: string;
  options: [T, string][];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs text-slate-400">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([option, text]) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            className={`min-w-11 rounded-xl border px-3 py-2 text-sm font-semibold ${
              option === value ? 'border-emerald-500 bg-emerald-500 text-slate-950' : 'border-slate-700 bg-slate-800 text-slate-200'
            }`}
            onClick={() => onPick(option)}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
