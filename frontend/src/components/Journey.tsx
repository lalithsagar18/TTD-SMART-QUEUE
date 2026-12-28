import { useLayoutEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useT, type Key } from '../lib/i18n';
import { STAGES } from '../lib/sim';
import { Diya, Gopuram } from './Art';

/** Seven stages, seven hills. The lit part of the path is the part you have climbed. */
const TRAIL =
  'M40 250 C90 250 110 196 160 200 C210 204 230 232 280 214 C330 196 340 150 400 156 C460 162 470 202 530 188 C590 174 600 112 660 118 C720 124 730 150 780 132 C840 110 850 80 900 74';
/** Where each stage sits along the path, as a fraction of its length. */
const STOPS = [0, 0.17, 0.34, 0.5, 0.66, 0.83, 1];

export function Journey({ stage, progress }: { stage: number; progress: number }) {
  const { t } = useT();
  const path = useRef<SVGPathElement>(null);
  const [length, setLength] = useState(1000);
  const [points, setPoints] = useState<{ x: number; y: number }[]>([]);

  useLayoutEffect(() => {
    const p = path.current;
    if (!p) return;
    const total = p.getTotalLength();
    setLength(total);
    setPoints(STOPS.map((s) => p.getPointAtLength(s * total)));
  }, []);

  // stage 0 waits at the start; stages 1-5 share the climb; 6 is the summit
  const along = stage === 0 ? 0 : stage >= 6 ? 1 : STOPS[1] + progress * (1 - STOPS[1]);
  const here = path.current && points.length ? path.current.getPointAtLength(along * length) : undefined;

  return (
    <div>
      <div className="relative">
        <svg viewBox="0 0 960 300" className="block w-full" aria-hidden="true">
          <path d="M0 270 C90 190 170 250 250 205 C330 160 380 240 460 190 C540 140 610 220 690 140 C770 70 850 150 960 90 V300 H0Z" fill="rgb(var(--raised))" opacity="0.65" />
          <path d="M0 290 C110 230 190 300 300 255 C420 205 480 290 600 230 C720 175 820 250 960 185 V300 H0Z" fill="rgb(var(--raised))" />
          <path ref={path} d={TRAIL} fill="none" stroke="rgb(var(--line))" strokeWidth="10" strokeLinecap="round" />
          <path
            d={TRAIL}
            fill="none"
            stroke="rgb(var(--gold-fill))"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${along * length} ${length}`}
            style={{ transition: 'stroke-dasharray 0.9s linear', opacity: along > 0 ? 1 : 0 }}
          />
          {points.map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r="15" fill={i <= stage && stage > 0 ? 'rgb(var(--gold-fill))' : 'rgb(var(--surface))'} stroke="rgb(var(--gold-fill))" strokeWidth="3" />
              <text x={p.x} y={p.y + 5.5} textAnchor="middle" fontSize="16" fontWeight="700" fill={i <= stage && stage > 0 ? 'rgb(var(--on-gold))' : 'rgb(var(--ink))'}>
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
        <Gopuram className="absolute right-[1.25%] top-0 h-[19%] w-[10%]" />
        {here && (
          <div
            className="absolute -translate-x-1/2 -translate-y-full"
            style={{ left: `${(here.x / 960) * 100}%`, top: `${((here.y - 8) / 300) * 100}%`, transition: 'left 0.9s linear, top 0.9s linear' }}
          >
            <Diya className="h-8 w-10 drop-shadow-[0_0_10px_rgb(255_181_46/0.9)] sm:h-11 sm:w-14" />
          </div>
        )}
      </div>

      <ol className="mt-3 grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-7">
        {STAGES.map((s, i) => {
          const done = stage > i || stage === 6;
          const current = stage === i && stage !== 6;
          return (
            <li key={s} aria-current={current ? 'step' : undefined} className="text-center">
              <span
                className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold ${
                  done ? 'border-transparent bg-goldfill text-ongold' : current ? 'border-gold text-gold' : 'border-line text-muted'
                }`}
              >
                {done ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`mt-1 block text-xs leading-tight ${current ? 'font-bold text-gold' : 'text-muted'}`}>{t(`st${i}` as Key)}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
