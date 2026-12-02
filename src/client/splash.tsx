import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { SplashStatsPayload } from '../shared/api.ts';
import { generateDailyPuzzle } from '../shared/puzzle/generator.ts';
import {
  getDailyDifficultyForDate,
  getDailyDifficultyLabel,
  getPuzzleNumber,
  getTodayDateKey,
} from '../shared/puzzle/prng.ts';

function SplashOpticalCrest({ solved }: { solved: boolean }) {
  const mainBeam = solved ? '#34d399' : '#fbbf24';
  const mainHaze = solved ? '#059669' : '#b45309';
  const splitBeam = solved ? '#6ee7b7' : '#38bdf8';
  const splitHaze = solved ? '#10b981' : '#0284c7';

  return (
    <div
      className={`relative w-full max-w-[300px] rounded-2xl border p-2.5 ${
        solved
          ? 'pv-vault-chassis-solved border-emerald-400/55'
          : 'pv-vault-chassis border-[#2d3b54]'
      }`}
    >
      {/* Corner fasteners */}
      <span aria-hidden="true" className="absolute top-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#3a4a66]" />
      <span aria-hidden="true" className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#3a4a66]" />
      <span aria-hidden="true" className="absolute bottom-1.5 left-1.5 h-1.5 w-1.5 rounded-full bg-[#3a4a66]" />
      <span aria-hidden="true" className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#3a4a66]" />

      <svg
        viewBox="0 0 280 132"
        className="h-auto w-full rounded-xl border border-[#223047] bg-[#080c14]"
        role="img"
        aria-label="PrismVault laser refracting through a beam splitter into two crystal receptors"
      >
        <defs>
          <filter id="sp-haze" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <filter id="sp-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="sp-floor-amber" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={mainBeam} stopOpacity="0.22" />
            <stop offset="100%" stopColor={mainBeam} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="sp-floor-cyan" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={splitBeam} stopOpacity="0.22" />
            <stop offset="100%" stopColor={splitBeam} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sp-metal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="50%" stopColor="#fef3c7" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <linearGradient id="sp-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(186,230,253,0.6)" />
            <stop offset="50%" stopColor="rgba(56,189,248,0.22)" />
            <stop offset="100%" stopColor="rgba(14,165,233,0.45)" />
          </linearGradient>
          <radialGradient id="sp-emit" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="50%" stopColor={solved ? '#6ee7b7' : '#fde68a'} />
            <stop offset="100%" stopColor={solved ? '#059669' : '#d97706'} />
          </radialGradient>
        </defs>

        {/* Machined optical chamber grid tiles */}
        <g stroke="#172133" strokeWidth="1.2">
          <line x1="70" y1="0" x2="70" y2="132" />
          <line x1="140" y1="0" x2="140" y2="132" />
          <line x1="210" y1="0" x2="210" y2="132" />
          <line x1="0" y1="66" x2="280" y2="66" />
        </g>

        {/* Optical bench alignment micro-dots */}
        <circle cx="105" cy="99" r="1.4" fill="#334155" />
        <circle cx="175" cy="99" r="1.4" fill="#334155" />

        {/* Ambient floor light-spill directly under beams */}
        <ellipse cx="140" cy="33" rx="95" ry="22" fill="url(#sp-floor-amber)" />
        <ellipse cx="192" cy="99" rx="68" ry="22" fill="url(#sp-floor-cyan)" />

        {/* Decorative machined wall block seated cleanly in bottom-left cell */}
        <g>
          <rect x="14" y="78" width="42" height="42" rx="6" fill="#182234" stroke="#364663" strokeWidth="1.4" />
          <rect x="22" y="86" width="26" height="26" rx="3" fill="#121927" stroke="#28354d" strokeWidth="1.2" />
          <line x1="26" y1="90" x2="44" y2="108" stroke="#222f46" strokeWidth="1.4" />
          <line x1="44" y1="90" x2="26" y2="108" stroke="#222f46" strokeWidth="1.4" />
        </g>

        {/* Pass 1: Atmospheric haze */}
        <g filter="url(#sp-haze)" opacity="0.4">
          <line x1="44" y1="33" x2="140" y2="33" stroke={mainHaze} strokeWidth="13" strokeLinecap="round" />
          <line x1="140" y1="33" x2="242" y2="33" stroke={mainHaze} strokeWidth="12" strokeLinecap="round" />
          <line x1="140" y1="33" x2="140" y2="99" stroke={splitHaze} strokeWidth="12" strokeLinecap="round" />
          <line x1="140" y1="99" x2="242" y2="99" stroke={splitHaze} strokeWidth="12" strokeLinecap="round" />
        </g>

        {/* Pass 2: Glowing Laser Beams */}
        <g filter="url(#sp-glow)">
          <line x1="44" y1="33" x2="242" y2="33" stroke={mainBeam} strokeWidth="4.6" strokeLinecap="round" />
          <line x1="140" y1="33" x2="140" y2="99" stroke={splitBeam} strokeWidth="4.4" strokeLinecap="round" />
          <line x1="140" y1="99" x2="242" y2="99" stroke={splitBeam} strokeWidth="4.4" strokeLinecap="round" />
        </g>

        {/* Pass 3: White-hot inner filament + directional photon flow */}
        <line x1="44" y1="33" x2="242" y2="33" stroke="#fffbeb" strokeWidth="1.7" opacity="0.9" />
        <line x1="140" y1="33" x2="140" y2="99" stroke="#e0f2fe" strokeWidth="1.7" opacity="0.9" />
        <line x1="140" y1="99" x2="242" y2="99" stroke="#e0f2fe" strokeWidth="1.7" opacity="0.9" />
        <line
          x1="44"
          y1="33"
          x2="242"
          y2="33"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeDasharray="6 22"
          strokeLinecap="round"
          className="pv-beam-flow"
        />
        <line
          x1="140"
          y1="33"
          x2="140"
          y2="99"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeDasharray="6 22"
          strokeLinecap="round"
          className="pv-beam-flow"
        />
        <line
          x1="140"
          y1="99"
          x2="242"
          y2="99"
          stroke="#ffffff"
          strokeWidth="2.1"
          strokeDasharray="6 22"
          strokeLinecap="round"
          className="pv-beam-flow"
        />

        {/* Collimator Laser Emitter */}
        <g>
          <rect x="14" y="18" width="28" height="30" rx="6" fill="#1e293b" stroke={mainBeam} strokeWidth="2.2" />
          <path d="M41 24 L52 27 L52 39 L41 42 Z" fill="#29364d" stroke={mainBeam} strokeWidth="1.8" />
          <circle cx="28" cy="33" r="8" fill="url(#sp-emit)" className="pv-core-pulse" />
        </g>

        {/* Dichroic Beam Splitter (140, 33) */}
        <g>
          <circle cx="140" cy="33" r="22" fill="rgba(14,165,233,0.08)" stroke="rgba(56,189,248,0.45)" strokeWidth="1.3" strokeDasharray="4 3" />
          <g transform="rotate(45 140 33)">
            <rect x="120" y="27" width="40" height="12" rx="4" fill="url(#sp-glass)" stroke="#38bdf8" strokeWidth="1.8" />
            <line x1="124" y1="33" x2="156" y2="33" stroke="#e0f2fe" strokeWidth="1.6" strokeDasharray="5 4" />
          </g>
          <circle cx="140" cy="33" r="3.4" fill="#fef3c7" />
        </g>

        {/* Solid Silvered Mirror (140, 99) */}
        <g>
          <circle cx="140" cy="99" r="22" fill="rgba(148,163,184,0.06)" stroke="rgba(251,191,36,0.45)" strokeWidth="1.3" />
          <g transform="rotate(45 140 99)">
            <rect x="120" y="94" width="40" height="10" rx="4" fill="#182235" stroke="#94a3b8" strokeWidth="1.6" />
            <rect x="123" y="97" width="34" height="4" rx="2" fill="url(#sp-metal)" />
          </g>
          <circle cx="140" cy="99" r="3.2" fill="#e0f2fe" />
        </g>

        {/* Faceted Crystal Receptors (Targets) */}
        <g>
          {/* Top receptor */}
          <polygon
            points="245,14 259,21 264,33 259,45 245,52 231,45 226,33 231,21"
            fill={solved ? '#063d2f' : '#332006'}
            stroke={mainBeam}
            strokeWidth="2.2"
          />
          <polygon points="245,20 256,33 245,46 234,33" fill={mainBeam} stroke="#fffbeb" strokeWidth="1.4" />
          <polygon points="245,26 250,33 245,40 240,33" fill="#fffbeb" opacity="0.85" />

          {/* Bottom receptor */}
          <polygon
            points="245,80 259,87 264,99 259,111 245,118 231,111 226,99 231,87"
            fill={solved ? '#063d2f' : '#082c42'}
            stroke={splitBeam}
            strokeWidth="2.2"
          />
          <polygon points="245,86 256,99 245,112 234,99" fill={splitBeam} stroke="#e0f2fe" strokeWidth="1.4" />
          <polygon points="245,92 250,99 245,106 240,99" fill="#e0f2fe" opacity="0.85" />
        </g>
      </svg>
    </div>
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

  const dailyTier = getDailyDifficultyForDate(stats.dateKey);
  const dailyTierLabel = getDailyDifficultyLabel(dailyTier);
  const tierBadgeClass =
    dailyTier === 'master'
      ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
      : dailyTier === 'expert'
        ? 'border-orange-400/50 bg-orange-500/15 text-orange-200'
        : dailyTier === 'hard'
          ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
          : '';

  return (
    <main className="flex min-h-full w-full flex-col items-center justify-center px-4 py-5 text-slate-100">
      <div className="flex w-full max-w-[380px] flex-col items-center gap-4 text-center">
        {/* Title & Daily Stamp */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-center gap-2 font-mono-tabular text-xs font-medium text-amber-300/90">
            <span>DAILY VAULT #{stats.puzzleNumber}</span>
            <span aria-hidden="true" className="text-slate-600">
              /
            </span>
            <span className="text-slate-400">{stats.dateKey}</span>
            {dailyTier !== 'standard' && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${tierBadgeClass}`}
              >
                {dailyTierLabel}
              </span>
            )}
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

        {/* Machined Optical Vault Preview */}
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
              6x6 Optical Laser Vault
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
          className={`flex min-h-[48px] w-full max-w-[270px] cursor-pointer items-center justify-center rounded-xl px-5 text-sm font-bold shadow-lg transition-transform duration-150 active:scale-[0.98] ${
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
