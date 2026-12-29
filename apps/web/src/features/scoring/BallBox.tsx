/** One ball in a bordered box: wickets red, boundaries green, extras amber. */
export function BallBox({ ball }: { ball: string }) {
  const out = ball.endsWith('+W');
  const colour = out
    ? 'border-red-500 bg-red-500/20 text-red-300'
    : /^[46]/.test(ball) && !ball.endsWith('OT')
      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
      : /WD|NB|B|OT/.test(ball)
        ? 'border-amber-500/70 text-amber-300'
        : 'border-slate-600 text-slate-200';
  return (
    <span className={`inline-flex h-7 min-w-7 items-center justify-center rounded-md border px-1 text-xs font-bold ${colour}`}>
      {ball === '0+W' ? 'W' : ball}
    </span>
  );
}

export function BallRow({ balls, label }: { balls: string[]; label: string }) {
  return (
    <span className="flex flex-wrap gap-1" aria-label={label}>
      {balls.map((ball, i) => (
        <BallBox key={i} ball={ball} />
      ))}
    </span>
  );
}
