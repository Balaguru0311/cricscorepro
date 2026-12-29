import type { ReactNode } from 'react';

export const input =
  'w-full rounded-xl border border-slate-700 bg-slate-800 p-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none';
export const primary =
  'w-full rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400';
export const secondary =
  'rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-slate-400">{label}</span>
      {children}
    </label>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-300">
      {message}
    </p>
  );
}

const paths = {
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  remove: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5',
  swap: 'M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16',
};

export function IconButton({ icon, label, onClick }: { icon: keyof typeof paths; label: string; onClick: () => void }) {
  const colour = { edit: 'text-sky-400', remove: 'text-red-400', swap: 'text-amber-400' }[icon];
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-slate-700 ${colour}`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={paths[icon]} />
      </svg>
    </button>
  );
}
