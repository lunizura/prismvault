import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { SplashStatsPayload } from '../shared/api.ts';
import { generateDailyPuzzle } from '../shared/puzzle/generator.ts';
import { getPuzzleNumber, getTodayDateKey } from '../shared/puzzle/prng.ts';

function SplashOpticalCrest({ solved }: { solved: boolean }) {
  const mainBeam = solved ? '#34d399' : '#fbbf24';
  const splitBeam = solved ? '#6ee7b7' : '#38bdf8';

  return (
    <svg
      viewBox="0 0 260 124"
      className="h-auto w-full max-w-[260px]"
      role="img"
      aria-label="PrismVault laser refracting through a beam splitter into two crystal receptors"
    >
      <defs>
        <filter id="splash-beam-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Recessed vault chamber frame */}
      <rect
        x="8"
        y="8"
        width="244"
        height="108"
        rx="14"
        fill="#0e1420"
        stroke={solved ? 'rgba(52,211,153,0.45)' : '#253147'}
        strokeWidth="1.5"
      />

      {/* Subtle internal chamber dividers */}
      <line x1="68" y1="16" x2="68" y2="108" stroke="#182235" strokeWidth="1" />
      <line x1="130" y1="16" x2="130" y2="108" stroke="#182235" strokeWidth="1" />
      <line x1="192" y1="16" x2="192" y2="108" stroke="#182235" strokeWidth="1" />
      <line x1="16" y1="62" x2="244" y2="62" stroke="#182235" strokeWidth="1" />

      {/* Glowing Laser Beams */}
      <g filter="url(#splash-beam-glow)">
        {/* Emitter -> Splitter */}
        <line x1="40" y1="62" x2="130" y2="62" stroke={mainBeam} strokeWidth="4.5" strokeLinecap="round" />
        {/* Straight transmitted ray -> Target 1 */}
        <line x1="130" y1="62" x2="218" y2="62" stroke={mainBeam} strokeWidth="4" strokeLinecap="round" />
        {/* Split reflected ray -> Mirror -> Target 2 */}
        <line x1="130" y1="62" x2="130" y2="30" stroke={splitBeam} strokeWidth="4" strokeLinecap="round" />
        <line x1="130" y1="30" x2="218" y2="30" stroke={splitBeam} strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* Directional animated photon flow */}
      <line
        x1="40"
        y1="62"
        x2="218"
        y2="62"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeDasharray="5 19"
        strokeLinecap="round"
        className="pv-beam-flow"
      />
      <line
        x1="130"
        y1="62"
        x2="130"
        y2="30"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeDasharray="5 19"
        strokeLinecap="round"
        className="pv-beam-flow"
      />
      <line
        x1="130"
        y1="30"
        x2="218"
        y2="30"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeDasharray="5 19"
        strokeLinecap="round"
        className="pv-beam-flow"
      />

      {/* Emitter */}
      <rect x="22" y="49" width="24" height="26" rx="5" fill="#1e293b" stroke={mainBeam} strokeWidth="2" />
      <circle cx="34" cy="62" r="5" fill={mainBeam} />
      <circle cx="34" cy="62" r="2.2" fill="#fef3c7" />

      {/* Dichroic Splitter at center */}
      <g transform="rotate(-45 130 62)">
        <rect
          x="113"
          y="56"
          width="34"
          height="12"
          rx="4"
          fill="rgba(56,189,248,0.28)"
          stroke="#38bdf8"
          strokeWidth="2"
        />
        <line x1="117" y1="62" x2="143" y2="62" stroke="#e0f2fe" strokeWidth="1.5" strokeDasharray="4 3" />
      </g>

      {/* Top Mirror */}
      <g transform="rotate(-45 130 30)">
        <rect x="115" y="26" width="30" height="8" rx="3" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.6" />
        <rect x="118" y="28.5" width="24" height="3" rx="1.5" fill="#fef3c7" />
      </g>

      {/* Target Receptors */}
      <g>
        <polygon points="222,19 233,30 222,41 211,30" fill={solved ? '#34d399' : '#38bdf8'} stroke="#e0f2fe" strokeWidth="1.8" />
        <polygon points="222,51 233,62 222,73 211,62" fill={solved ? '#34d399' : '#fbbf24'} stroke="#fef3c7" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

function readInitialUsername(): string {
  try {
    return context?.username ?? 'player';
  } catch {
    return 'player';
  }
}

export const Splash = () => {
  const fallbackDate = getTodayDateKey();
  const fallbackPuzzle = generateDailyPuzzle(fallbackDate);

  const [stats, setStats] = useState<SplashStatsPayload>({
    dateKey: fallbackDate,
    puzzleNumber: getPuzzleNumber(fallbackDate),
    username: readInitialUsername(),
    totalSolvesToday: 0,
    userStreak: 0,
    alreadySolvedToday: false,
    todayMoves: null,
    todayPar: fallbackPuzzle.par,
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      try {
        const res = await fetch('/api/splash-stats');
        if (!res.ok) return;
        const data: SplashStatsPayload = await res.json();
        if (active) {
          setStats(data);
        }
      } catch {
        // Keep deterministic fallback values
      } finally {
        if (active) setLoaded(true);
      }
    };
    void loadStats();
    return () => {
      active = false;
    };
  }, []);

  const handleLaunch = (e: ReactMouseEvent<HTMLButtonElement>) => {
    void requestExpandedMode(e.nativeEvent, 'game');
  };

  return (
    <main className="flex min-h-full w-full flex-col items-center justify-center bg-[#090c12] px-4 py-5 text-slate-100">
      <div className="flex w-full max-w-[380px] flex-col items-center gap-4 text-center">
        {/* Title & Daily Stamp */}
        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2 font-mono-tabular text-xs font-medium text-amber-300/90">
            <span>DAILY VAULT #{stats.puzzleNumber}</span>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="text-slate-400">{stats.dateKey}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            PrismVault
          </h1>
          <p className="text-xs leading-relaxed text-slate-400">
            Rotate mirrors &amp; split beams to lock every crystal receptor in Par{' '}
            <span className="font-mono-tabular font-semibold text-slate-200">
              {stats.todayPar}
            </span>{' '}
            moves.
          </p>
        </div>

        {/* Optical Preview Graphic */}
        <SplashOpticalCrest solved={stats.alreadySolvedToday} />

        {/* Live Community Telemetry (honest real Redis data only) */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
          {loaded && stats.totalSolvesToday > 0 ? (
            <span className="rounded-lg border border-[#243147] bg-[#101623] px-2.5 py-1 text-slate-300">
              <strong className="font-mono-tabular text-slate-100">
                {stats.totalSolvesToday}
              </strong>{' '}
              {stats.totalSolvesToday === 1 ? 'unlock' : 'unlocks'} today
            </span>
          ) : (
            <span className="rounded-lg border border-[#243147] bg-[#101623] px-2.5 py-1 text-slate-300">
              6x6 Optical Laser Puzzle
            </span>
          )}

          {stats.userStreak > 0 && (
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-mono-tabular font-semibold text-amber-300">
              {stats.userStreak}d streak
            </span>
          )}

          {stats.alreadySolvedToday && stats.todayMoves !== null && (
            <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-mono-tabular font-semibold text-emerald-300">
              Solved ({stats.todayMoves}/{stats.todayPar})
            </span>
          )}
        </div>

        {/* Primary Launch CTA */}
        <button
          type="button"
          onClick={handleLaunch}
          className={`flex min-h-[48px] w-full max-w-[260px] cursor-pointer items-center justify-center rounded-xl px-5 text-sm font-bold transition-transform duration-150 active:scale-[0.98] ${
            stats.alreadySolvedToday
              ? 'bg-emerald-400 text-[#061510] hover:bg-emerald-300'
              : 'bg-amber-400 text-[#090c12] hover:bg-amber-300'
          }`}
        >
          {stats.alreadySolvedToday ? 'View Result & Endless Mode' : "Unlock Today's Vault"}
        </button>
      </div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
