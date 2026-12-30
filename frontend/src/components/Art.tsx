import type { CSSProperties } from 'react';
/** Original line art for the app: namam mark, hills, gopuram, vimanam, bell, lamps, conch. */
import { useMemo, useState } from 'react';
import { ringBell } from '../lib/audio';
import { useT } from '../lib/i18n';

export function Namam({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#120F36" />
      <path d="M8 6v13a8 8 0 0 0 16 0V6h-4v13a4 4 0 0 1-8 0V6z" fill="#FFF6E6" />
      <path d="M14.5 8h3v14h-3z" fill="#E8364F" />
    </svg>
  );
}

export function Conch({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 3c6 4 9 10 7 17-2 6-8 10-15 9l-7-2c3-1 4-3 4-6-2-5 0-11 4-14 2-1 4-3 7-4z" />
      <path d="M20 3c-1 4-1 6 1 9 3 4 3 8 0 11-3 3-8 3-11 0" />
      <path d="M13 12c3 1 5 4 4 7s-4 3-6 2" />
    </svg>
  );
}

const RIDGES = [
  // seven ridges, far to near
  'M0 560 C130 500 220 470 330 500 C420 524 500 440 620 462 C760 488 850 420 980 452 C1130 488 1260 430 1440 470 V900 H0Z',
  'M0 600 C110 560 210 520 340 556 C460 590 560 512 690 530 C800 546 900 500 1030 530 C1180 566 1300 505 1440 540 V900 H0Z',
  'M0 640 C160 590 250 612 370 624 C500 636 560 566 700 586 C850 606 930 560 1070 588 C1210 616 1330 570 1440 600 V900 H0Z',
  'M0 692 C120 660 220 650 350 674 C500 700 610 632 760 652 C890 670 980 630 1110 660 C1250 692 1340 650 1440 668 V900 H0Z',
  'M0 744 C150 700 280 718 400 732 C540 748 660 696 800 714 C940 732 1050 690 1180 718 C1300 744 1380 722 1440 728 V900 H0Z',
  'M0 800 C140 770 260 772 390 790 C540 808 680 756 830 778 C970 798 1100 756 1220 778 C1320 796 1390 786 1440 790 V900 H0Z',
  'M0 856 C180 826 320 838 470 846 C640 854 760 820 920 838 C1080 854 1240 826 1440 846 V900 H0Z',
];

/** The pilgrim path, lit with lamps, climbing to the temple. */
const PATH = 'M-20 890 C200 850 420 860 500 800 C590 735 300 730 420 680 C560 622 720 700 700 620 C686 560 500 590 560 540 C600 508 660 520 690 486';

export function Hills({ animate = true }: { animate?: boolean }) {
  const stars = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        x: (i * 397.3) % 1440,
        y: (i * 151.7) % 430,
        r: 0.7 + ((i * 7) % 5) * 0.28,
        delay: (i % 11) * 0.45,
      })),
    [],
  );
  const motion = animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgb(var(--bg))" />
          <stop offset="0.55" stopColor="#3b1f66" stopOpacity="0.55" />
          <stop offset="0.72" stopColor="#c2562f" stopOpacity="0.38" />
          <stop offset="1" stopColor="rgb(var(--bg))" />
        </linearGradient>
        <radialGradient id="lamp">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.35" stopColor="#ffb52e" />
          <stop offset="1" stopColor="#ff8a00" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#sky)" />
      <g fill="#fff6e6">
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} style={{ animation: `twinkle 3.6s ${s.delay}s ease-in-out infinite` }} />
        ))}
      </g>
      {RIDGES.map((d, i) => (
        <path key={d} d={d} fill="rgb(var(--bg))" fillOpacity={1} style={{ filter: `brightness(${1.75 - i * 0.13}) saturate(${1.15 - i * 0.04})` }} />
      ))}
      <path d={PATH} fill="none" stroke="#f4b942" strokeOpacity="0.28" strokeWidth="3" strokeDasharray="2 12" strokeLinecap="round" />
      {motion &&
        Array.from({ length: 26 }, (_, i) => (
          <circle key={i} r={9} fill="url(#lamp)">
            <animateMotion dur="52s" begin={`-${i * 2}s`} repeatCount="indefinite" path={PATH} />
          </circle>
        ))}
    </svg>
  );
}

/** Tiered Dravidian gateway tower. */
export function Gopuram({ className, style }: { className?: string; style?: CSSProperties }) {
  const tiers = [0, 1, 2, 3, 4];
  return (
    <svg viewBox="0 0 240 260" className={className} style={style} aria-hidden="true">
      {tiers.map((i) => {
        const w = 96 + i * 28;
        const y = 52 + i * 34;
        const x = 120 - w / 2;
        return (
          <g key={i}>
            <path d={`M${x} ${y + 34} L${x + 9} ${y + 8} H${x + w - 9} L${x + w} ${y + 34} Z`} fill="#c9912a" />
            <rect x={x - 5} y={y + 30} width={w + 10} height="6" rx="2" fill="#f4c65c" />
            {Array.from({ length: 3 + i }, (_, k) => {
              const cx = x + ((k + 0.5) * w) / (3 + i);
              return <path key={k} d={`M${cx - 6} ${y + 30} v-9 a6 6 0 0 1 12 0 v9z`} fill="#5a3a0a" />;
            })}
          </g>
        );
      })}
      <path d="M78 52 C78 26 98 18 120 18 C142 18 162 26 162 52 Z" fill="#f4c65c" />
      {[96, 120, 144].map((x) => (
        <g key={x} fill="#ffe29a">
          <circle cx={x} cy="18" r="5" />
          <path d={`M${x - 1.5} 14 L${x} 3 L${x + 1.5} 14Z`} />
        </g>
      ))}
      <rect x="10" y="226" width="220" height="34" fill="#a8761c" />
      <path d="M96 260 v-22 a24 24 0 0 1 48 0 v22z" fill="#3a2406" />
    </svg>
  );
}

export function Bell({ className }: { className?: string }) {
  const [swing, setSwing] = useState(0);
  const { t } = useT();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        setSwing((n) => n + 1);
        ringBell();
      }}
      aria-label={t('ringBell')}
      title={t('ringBell')}
    >
      <svg key={swing} viewBox="0 0 80 130" className={`h-full w-full ${swing ? 'swing' : ''}`} aria-hidden="true">
        <defs>
          <linearGradient id="brass" x1="0" x2="1">
            <stop offset="0" stopColor="#7a4d0c" />
            <stop offset="0.35" stopColor="#f7d271" />
            <stop offset="0.6" stopColor="#c58a22" />
            <stop offset="1" stopColor="#6d430a" />
          </linearGradient>
        </defs>
        <path d="M40 0 V38" stroke="#c58a22" strokeWidth="3" strokeDasharray="7 3" />
        <circle cx="40" cy="41" r="7" fill="url(#brass)" />
        <path d="M40 46 C20 46 18 68 17 82 C16 96 8 100 6 106 H74 C72 100 64 96 63 82 C62 68 60 46 40 46Z" fill="url(#brass)" />
        <rect x="4" y="104" width="72" height="7" rx="3.5" fill="url(#brass)" />
        <circle cx="40" cy="119" r="7" fill="url(#brass)" />
      </svg>
    </button>
  );
}

export function Diya({ className = 'h-8 w-10', lit = true }: { className?: string; lit?: boolean }) {
  return (
    <svg viewBox="0 0 40 34" className={className} aria-hidden="true">
      {lit && <path className="flame" d="M20 2 C26 10 26 15 20 18 C14 15 14 10 20 2Z" fill="#ffb52e" />}
      {lit && <path className="flame" d="M20 8 C23 12 23 15 20 17 C17 15 17 12 20 8Z" fill="#fff3c4" />}
      {/* an unlit lamp keeps a faint flame shape, so it still reads as a lamp */}
      {!lit && <path d="M20 4 C25.5 11 25.5 15 20 18 C14.5 15 14.5 11 20 4Z" fill="none" stroke="currentColor" strokeWidth="1.4" />}
      <path d="M3 19 H37 C35 29 28 33 20 33 C12 33 5 29 3 19Z" fill="#b5622a" />
      <path d="M3 19 H37 L34 23 H6Z" fill="#e0864a" />
    </svg>
  );
}

/** Marigold and jasmine falling once, for a moment worth celebrating. */
export function Petals({ count = 46 }: { count?: number }) {
  const petals = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 37.7) % 100,
        delay: (i % 12) * 0.16,
        time: 3.2 + (i % 7) * 0.45,
        drift: ((i % 9) - 4) * 28,
        size: 9 + (i % 5) * 3,
        color: ['#ff9f1c', '#ffbf3f', '#fff6e6', '#e8364f'][i % 4],
      })),
    [count],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden="true">
      {petals.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 block opacity-0"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.72,
            background: p.color,
            borderRadius: '100% 0 100% 0',
            animation: `petal ${p.time}s ${p.delay}s ease-in forwards`,
            ['--drift' as string]: `${p.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
