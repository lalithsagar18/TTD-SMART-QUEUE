/** A tiny trend line under a figure. The last point is marked. */
export function Spark({ values, label, className = '' }: { values: number[]; label: string; className?: string }) {
  if (values.length < 2) return null;
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const at = (v: number, i: number) => ({ x: 3 + (i / (values.length - 1)) * 90, y: 25 - ((v - low) / span) * 22 });
  const points = values.map(at);
  const end = points[points.length - 1];
  return (
    <svg viewBox="0 0 96 28" className={`h-7 w-24 text-gold ${className}`} role="img" aria-label={label}>
      <polyline points={points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={end.x} cy={end.y} r="3" fill="currentColor" />
    </svg>
  );
}
