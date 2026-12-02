import './index.css';

import { showToast } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  CommunitySnapshot,
  DailySolveRecord,
  InitPayload,
  PlayerStats,
  ShareResponse,
  SolveResponse,
} from '../shared/api.ts';
import {
  formatDuration,
  generateDailyPuzzle,
  generatePracticePuzzle,
  getDailyDifficultyLabel,
  getEndlessDifficultyForLevel,
  getFirstLevelForDifficulty,
  getMsUntilNextUtcDay,
  getTodayDateKey,
  tracePuzzle,
  type DifficultyTier,
  type MirrorOrientation,
  type PuzzleMode,
  type PuzzleSpec,
} from '../shared/puzzle/index.ts';
import { vaultAudio } from './audio/synth.ts';
import { HowToPlayModal } from './components/HowToPlayModal.tsx';
import {
  FlameIcon,
  HelpIcon,
  HintBulbIcon,
  PrismLogoIcon,
  ResetIcon,
  ShareCommentIcon,
  SoundOffIcon,
  SoundOnIcon,
  TrophyIcon,
  UndoIcon,
} from './components/Icons.tsx';
import type { ParticleOverlayHandle } from './components/ParticleOverlay.tsx';
import { LeaderboardModal } from './components/LeaderboardModal.tsx';
import { VaultBoard } from './components/VaultBoard.tsx';
import { VictorySheet } from './components/VictorySheet.tsx';

type MoveHistoryItem = {
  rotatableIndex: number;
  prevOrientations: MirrorOrientation[];
  prevVisualAngles: number[];
  prevLitHistory: number[];
};

const EMPTY_STATS: PlayerStats = {
  streak: 0,
  bestStreak: 0,
  totalSolved: 0,
  practiceSolved: 0,
  parCount: 0,
  lastSolvedDate: null,
};

const DIFFICULTY_TIERS: ReadonlyArray<{
  tier: DifficultyTier;
  label: string;
  activeClass: string;
}> = [
  { tier: 'standard', label: 'Normal', activeClass: 'border-sky-400/50 bg-sky-500/15 text-sky-200' },
  { tier: 'hard', label: 'Hard', activeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200' },
  { tier: 'expert', label: 'Expert', activeClass: 'border-orange-400/55 bg-orange-500/15 text-orange-200' },
  { tier: 'master', label: 'Master', activeClass: 'border-rose-400/55 bg-rose-500/15 text-rose-200' },
];

function initialAnglesForPuzzle(
  puzzle: PuzzleSpec,
  orientations?: readonly MirrorOrientation[]
): number[] {
  return puzzle.rotatables.map((piece, idx) => {
    const orient = orientations ? (orientations[idx] ?? piece.initialOrientation) : piece.initialOrientation;
    return orient === 0 ? -45 : 45;
  });
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function notifyUser(message: string, setBanner: (msg: string | null) => void): void {
  try {
    showToast(message);
  } catch {
    // Fallback inline toast when running outside Devvit iframe
    setBanner(message);
    window.setTimeout(() => setBanner(null), 2800);
  }
}

export const PrismVaultApp = () => {
  const [dateKey, setDateKey] = useState<string>(() => getTodayDateKey());
  const [mode, setMode] = useState<PuzzleMode>('daily');
  const [practiceLevel, setPracticeLevel] = useState<number>(1);
  const [username, setUsername] = useState<string>('player');
  const [stats, setStats] = useState<PlayerStats>(EMPTY_STATS);
  const [todayResult, setTodayResult] = useState<DailySolveRecord | null>(null);
  const [community, setCommunity] = useState<CommunitySnapshot | null>(null);
  const [loadingInit, setLoadingInit] = useState<boolean>(true);
  const [initError, setInitError] = useState<string | null>(null);

  const puzzle = useMemo(
    () =>
      mode === 'daily'
        ? generateDailyPuzzle(dateKey)
        : generatePracticePuzzle(practiceLevel),
    [mode, dateKey, practiceLevel]
  );

  // Board interactive state
  const [orientations, setOrientations] = useState<MirrorOrientation[]>(() =>
    puzzle.rotatables.map((r) => r.initialOrientation)
  );
  const [visualAngles, setVisualAngles] = useState<number[]>(() =>
    initialAnglesForPuzzle(puzzle)
  );
  const [moves, setMoves] = useState<number>(0);
  const [litHistory, setLitHistory] = useState<number[]>([]);
  const [undoStack, setUndoStack] = useState<MoveHistoryItem[]>([]);
  const [solved, setSolved] = useState<boolean>(false);
  const [replayingDaily, setReplayingDaily] = useState<boolean>(false);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  // Game-feel & polish state
  const [muted, setMuted] = useState<boolean>(() => vaultAudio.isMuted());
  const [hitStopActive, setHitStopActive] = useState<boolean>(false);
  const [shakeSignal, setShakeSignal] = useState<{ id: number; trauma: number } | null>(null);
  const [hintRotatableIndex, setHintRotatableIndex] = useState<number | null>(null);
  const [fallbackToast, setFallbackToast] = useState<string | null>(null);

  // Modals & network actions
  const [victoryOpen, setVictoryOpen] = useState<boolean>(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);
  const [countdownLabel, setCountdownLabel] = useState<string>(() =>
    formatCountdown(getMsUntilNextUtcDay())
  );

  const particleRef = useRef<ParticleOverlayHandle | null>(null);
  const solveRecordedRef = useRef<boolean>(false);

  const trace = useMemo(
    () => tracePuzzle(puzzle, orientations),
    [puzzle, orientations]
  );

  const triggerShake = useCallback((trauma: number) => {
    setShakeSignal((prev) => ({ id: (prev?.id ?? 0) + 1, trauma }));
  }, []);

  // Reset board state whenever switching mode, date, or practice level
  const loadBoardForPuzzle = useCallback(
    (nextPuzzle: PuzzleSpec, existingDaily: DailySolveRecord | null) => {
      setHintRotatableIndex(null);
      setHitStopActive(false);
      setReplayingDaily(false);

      if (nextPuzzle.mode === 'daily' && existingDaily) {
        setOrientations([...nextPuzzle.solutionOrientations]);
        setVisualAngles(
          initialAnglesForPuzzle(nextPuzzle, nextPuzzle.solutionOrientations)
        );
        setMoves(existingDaily.moves);
        setElapsedMs(existingDaily.elapsedMs);
        setLitHistory(existingDaily.litHistory);
        setUndoStack([]);
        setSolved(true);
        setStartedAt(null);
        solveRecordedRef.current = true;
      } else {
        const initOrients = nextPuzzle.rotatables.map((r) => r.initialOrientation);
        setOrientations(initOrients);
        setVisualAngles(initialAnglesForPuzzle(nextPuzzle, initOrients));
        setMoves(0);
        setElapsedMs(0);
        setLitHistory([]);
        setUndoStack([]);
        setSolved(false);
        setStartedAt(null);
        solveRecordedRef.current = false;
      }
    },
    []
  );

  // Initialize from Devvit server (/api/init)
  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoadingInit(true);
      setInitError(null);
      try {
        const res = await fetch('/api/init');
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data: InitPayload = await res.json();
        if (!active) return;

        setDateKey(data.dateKey);
        setUsername(data.username);
        setStats(data.stats);
        setTodayResult(data.todayResult);
        setCommunity(data.community);

        const dailyPuzzle = generateDailyPuzzle(data.dateKey);
        loadBoardForPuzzle(dailyPuzzle, data.todayResult);
      } catch {
        if (!active) return;
        // Graceful offline/local preview mode so Vite preview works smoothly
        setInitError(null);
        const dailyPuzzle = generateDailyPuzzle(getTodayDateKey());
        loadBoardForPuzzle(dailyPuzzle, null);
      } finally {
        if (active) setLoadingInit(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadBoardForPuzzle]);

  // Live solve timer (starts on first mirror click, stops immediately on solve)
  useEffect(() => {
    if (solved || startedAt === null) return;
    const interval = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 250);
    return () => window.clearInterval(interval);
  }, [solved, startedAt]);

  // Next Daily Vault UTC countdown
  useEffect(() => {
    const interval = window.setInterval(() => {
      setCountdownLabel(formatCountdown(getMsUntilNextUtcDay()));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const res = await fetch(`/api/leaderboard?date=${encodeURIComponent(dateKey)}`);
      if (!res.ok) throw new Error('Could not load leaderboard');
      const snapshot: CommunitySnapshot = await res.json();
      setCommunity(snapshot);
    } catch {
      setLeaderboardError('Unable to reach the daily leaderboard right now.');
    } finally {
      setLeaderboardLoading(false);
    }
  }, [dateKey]);

  const submitSolveToServer = useCallback(
    async (payload: {
      solveMode: PuzzleMode;
      solveDateKey: string;
      solvePracticeLevel: number;
      finalMoves: number;
      finalElapsedMs: number;
      finalOrientations: MirrorOrientation[];
      finalLitHistory: number[];
    }) => {
      try {
        const res = await fetch('/api/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: payload.solveMode,
            dateKey: payload.solveDateKey,
            practiceLevel: payload.solvePracticeLevel,
            moves: payload.finalMoves,
            elapsedMs: payload.finalElapsedMs,
            orientations: payload.finalOrientations,
            litHistory: payload.finalLitHistory,
          }),
        });
        if (!res.ok) return;
        const data: SolveResponse = await res.json();
        setStats(data.stats);
        if (data.todayResult) {
          setTodayResult(data.todayResult);
        }
        if (data.community) {
          setCommunity(data.community);
        }
      } catch {
        // Offline/local preview fallback: update local stats optimistically
        setStats((prev) =>
          payload.solveMode === 'daily'
            ? {
                ...prev,
                streak: Math.max(1, prev.streak + (prev.lastSolvedDate === payload.solveDateKey ? 0 : 1)),
                bestStreak: Math.max(prev.bestStreak, prev.streak + 1),
                totalSolved: prev.totalSolved + 1,
                parCount: prev.parCount + (payload.finalMoves <= puzzle.par ? 1 : 0),
                lastSolvedDate: payload.solveDateKey,
              }
            : {
                ...prev,
                practiceSolved: prev.practiceSolved + 1,
              }
        );
      }
    },
    [puzzle.par]
  );

  // Core rotate interaction with layered game feel
  const handleRotate = useCallback(
    (rotatableIndex: number, row: number, col: number) => {
      if (solved) return;

      const piece = puzzle.rotatables[rotatableIndex];
      if (!piece) return;

      const now = Date.now();
      const effectiveStart = startedAt ?? now;
      if (startedAt === null) {
        setStartedAt(now);
      }

      const prevTrace = trace;
      const nextOrientations = orientations.map((o, idx) =>
        idx === rotatableIndex ? (o === 0 ? 1 : 0) : o
      );
      const nextVisualAngles = visualAngles.map((deg, idx) =>
        idx === rotatableIndex ? deg + 90 : deg
      );
      const nextTrace = tracePuzzle(puzzle, nextOrientations);
      const nextMoves = moves + 1;
      const nextLitHistory = [...litHistory, nextTrace.litTargetCount];

      setUndoStack((stack) => [
        ...stack.slice(-30),
        {
          rotatableIndex,
          prevOrientations: orientations,
          prevVisualAngles: visualAngles,
          prevLitHistory: litHistory,
        },
      ]);

      setOrientations(nextOrientations);
      setVisualAngles(nextVisualAngles);
      setMoves(nextMoves);
      setLitHistory(nextLitHistory);
      setHintRotatableIndex(null);

      // Tier 1 (Small): mechanical click + optical spark burst
      vaultAudio.playRotate(piece.kind === 'splitter');
      particleRef.current?.burstAtCell(
        row,
        col,
        piece.kind === 'splitter' ? '#38bdf8' : '#fbbf24',
        7,
        135
      );

      if (nextTrace.isSolved) {
        // Tier 3 (Large): 90ms white-hot hit-stop -> resonant chord, trauma shake, celebration particles!
        const finalElapsed = Math.max(400, now - effectiveStart);
        setElapsedMs(finalElapsed);
        setSolved(true);
        setHitStopActive(true);

        const targetCoords = puzzle.cells
          .filter((c) => c.kind === 'target')
          .map((c) => ({ row: c.row, col: c.col }));

        window.setTimeout(() => {
          setHitStopActive(false);
          vaultAudio.playVaultUnlock();
          triggerShake(0.65);
          particleRef.current?.celebrateVault(targetCoords);
        }, 90);

        if (!solveRecordedRef.current) {
          solveRecordedRef.current = true;
          void submitSolveToServer({
            solveMode: mode,
            solveDateKey: dateKey,
            solvePracticeLevel: practiceLevel,
            finalMoves: nextMoves,
            finalElapsedMs: finalElapsed,
            finalOrientations: nextOrientations,
            finalLitHistory: nextLitHistory,
          });
        }

        window.setTimeout(() => {
          setVictoryOpen(true);
        }, 720);
      } else if (nextTrace.litTargetCount > prevTrace.litTargetCount) {
        // Tier 2 (Medium): harmonic receptor lock chime + subtle trauma shake + crystal burst
        vaultAudio.playTargetLock(nextTrace.litTargetCount);
        triggerShake(0.22);

        const prevLit = new Set(prevTrace.litTargetIndices);
        for (const tIdx of nextTrace.litTargetIndices) {
          if (!prevLit.has(tIdx)) {
            const targetCell = puzzle.cells.find(
              (c) => c.kind === 'target' && c.targetIndex === tIdx
            );
            if (targetCell) {
              particleRef.current?.burstAtCell(
                targetCell.row,
                targetCell.col,
                '#fef3c7',
                12,
                170
              );
            }
          }
        }
      } else if (nextTrace.litTargetCount < prevTrace.litTargetCount) {
        vaultAudio.playTargetLose();
      }
    },
    [
      solved,
      puzzle,
      startedAt,
      trace,
      orientations,
      visualAngles,
      moves,
      litHistory,
      triggerShake,
      submitSolveToServer,
      mode,
      dateKey,
      practiceLevel,
    ]
  );

  const handleUndo = useCallback(() => {
    if (solved || undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    if (!last) return;

    vaultAudio.playUtility('undo');
    setUndoStack((s) => s.slice(0, -1));
    setOrientations(last.prevOrientations);
    setVisualAngles(last.prevVisualAngles);
    setLitHistory(last.prevLitHistory);
    setMoves((m) => Math.max(0, m - 1));
    setHintRotatableIndex(null);
  }, [solved, undoStack]);

  const handleReset = useCallback(() => {
    if (solved || moves === 0) return;
    vaultAudio.playUtility('reset');
    const initOrients = puzzle.rotatables.map((r) => r.initialOrientation);
    setOrientations(initOrients);
    setVisualAngles(initialAnglesForPuzzle(puzzle, initOrients));
    setMoves(0);
    setLitHistory([]);
    setUndoStack([]);
    setHintRotatableIndex(null);
  }, [solved, moves, puzzle]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      vaultAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleSwitchMode = useCallback(
    (nextMode: PuzzleMode) => {
      if (nextMode === mode) return;
      setVictoryOpen(false);
      setMode(nextMode);
      const nextPuzzle =
        nextMode === 'daily'
          ? generateDailyPuzzle(dateKey)
          : generatePracticePuzzle(practiceLevel);
      loadBoardForPuzzle(nextPuzzle, nextMode === 'daily' ? todayResult : null);
    },
    [mode, dateKey, practiceLevel, todayResult, loadBoardForPuzzle]
  );

  const handleNextPracticeLevel = useCallback(() => {
    setVictoryOpen(false);
    const nextLevel = mode === 'practice' ? practiceLevel + 1 : practiceLevel;
    setMode('practice');
    setPracticeLevel(nextLevel);
    const nextPuzzle = generatePracticePuzzle(nextLevel);
    loadBoardForPuzzle(nextPuzzle, null);
  }, [mode, practiceLevel, loadBoardForPuzzle]);

  const handleSelectPracticeTier = useCallback(
    (tier: DifficultyTier) => {
      const targetLevel = getFirstLevelForDifficulty(tier);
      setVictoryOpen(false);
      setMode('practice');
      setPracticeLevel(targetLevel);
      const nextPuzzle = generatePracticePuzzle(targetLevel);
      loadBoardForPuzzle(nextPuzzle, null);
    },
    [loadBoardForPuzzle]
  );

  const handleReplayDaily = useCallback(() => {
    if (mode !== 'daily') return;
    setVictoryOpen(false);
    setHintRotatableIndex(null);
    setHitStopActive(false);
    const dailyPuzzle = generateDailyPuzzle(dateKey);
    const initOrients = dailyPuzzle.rotatables.map((r) => r.initialOrientation);
    setOrientations(initOrients);
    setVisualAngles(initialAnglesForPuzzle(dailyPuzzle, initOrients));
    setMoves(0);
    setElapsedMs(0);
    setLitHistory([]);
    setUndoStack([]);
    setSolved(false);
    setStartedAt(null);
    setReplayingDaily(true);
    // Keep solveRecordedRef true if already solved officially so Redis rank/streak stays locked
    solveRecordedRef.current = todayResult !== null;
    vaultAudio.playUtility('reset');
  }, [mode, dateKey, todayResult]);

  const handlePracticeHint = useCallback(() => {
    if (mode !== 'practice' || solved) return;
    const mismatchedIdx = orientations.findIndex(
      (orient, idx) => orient !== puzzle.solutionOrientations[idx]
    );
    if (mismatchedIdx !== -1) {
      setHintRotatableIndex(mismatchedIdx);
      const piece = puzzle.rotatables[mismatchedIdx];
      if (piece) {
        particleRef.current?.burstAtCell(piece.row, piece.col, '#fbbf24', 10, 120);
      }
      vaultAudio.playUtility('undo');
    }
  }, [mode, solved, orientations, puzzle]);

  const handleCopyShareText = useCallback((text: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).then(
        () => notifyUser('Spoiler-free grid copied to clipboard!', setFallbackToast),
        () => notifyUser('Copy your result card from the preview box.', setFallbackToast)
      );
    } else {
      notifyUser('Copy your result card from the preview box.', setFallbackToast);
    }
  }, []);

  const handleShareToComments = useCallback(async () => {
    if (sharing || mode !== 'daily') return;
    setSharing(true);
    try {
      const res = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateKey,
          moves,
          elapsedMs,
          litHistory,
        }),
      });
      if (!res.ok) throw new Error('Share request failed');
      const data: ShareResponse = await res.json();

      if (data.sharedAs === 'user' || data.sharedAs === 'app' || data.alreadyShared) {
        setTodayResult((prev) =>
          prev ? { ...prev, sharedToComments: true } : prev
        );
      }

      if (data.sharedAs === 'clipboard-only' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(data.shareText).catch(() => {});
      }

      notifyUser(data.message, setFallbackToast);
    } catch {
      notifyUser('Could not reach Reddit comments right now. Try Copy Grid.', setFallbackToast);
    } finally {
      setSharing(false);
    }
  }, [sharing, mode, dateKey, moves, elapsedMs, litHistory]);

  // Global keyboard shortcuts (Z=Undo, R=Reset, M=Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (victoryOpen || leaderboardOpen || helpOpen) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (key === 'r') {
        e.preventDefault();
        handleReset();
      } else if (key === 'm') {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [victoryOpen, leaderboardOpen, helpOpen, handleUndo, handleReset, handleToggleMute]);

  const openLeaderboard = useCallback(() => {
    setVictoryOpen(false);
    setLeaderboardOpen(true);
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  return (
    <div className="flex min-h-full w-full flex-col text-slate-100">
      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-[460px] items-center justify-between gap-2 px-3 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <PrismLogoIcon className="h-6 w-6 shrink-0" />
          <div className="leading-tight">
            <h1 className="text-sm font-bold tracking-tight text-slate-50">
              PrismVault
            </h1>
            <p className="font-mono-tabular text-[11px] text-slate-400">
              {mode === 'daily'
                ? `Daily #${puzzle.puzzleNumber} · ${getDailyDifficultyLabel(puzzle.difficulty)}`
                : `Endless #${practiceLevel} · u/${username}`}
            </p>
          </div>
        </div>

        <nav aria-label="Vault utilities" className="flex items-center gap-1">
          <button
            type="button"
            onClick={openLeaderboard}
            aria-label="Open daily leaderboard"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-[#1f2a3e] bg-[#101623] text-amber-400 transition-colors hover:bg-[#192338]"
          >
            <TrophyIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="How to play"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-[#1f2a3e] bg-[#101623] text-slate-300 transition-colors hover:bg-[#192338] hover:text-slate-100"
          >
            <HelpIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            aria-pressed={muted}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border border-[#1f2a3e] bg-[#101623] text-slate-300 transition-colors hover:bg-[#192338] hover:text-slate-100"
          >
            {muted ? (
              <SoundOffIcon className="h-4 w-4 text-slate-500" />
            ) : (
              <SoundOnIcon className="h-4 w-4 text-slate-200" />
            )}
          </button>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center gap-2.5 px-3 pb-4">
        {/* Mode Switcher (Daily vs Endless/Practice) */}
        <div
          role="tablist"
          aria-label="Game mode"
          className="grid grid-cols-2 gap-1 rounded-xl border border-[#1f2a3e] bg-[#0e1420] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'daily'}
            onClick={() => handleSwitchMode('daily')}
            className={`min-h-[40px] cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors ${
              mode === 'daily'
                ? 'bg-[#1c273d] text-amber-300 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Daily Vault #{generateDailyPuzzle(dateKey).puzzleNumber}
            {todayResult ? ' ✓' : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'practice'}
            onClick={() => handleSwitchMode('practice')}
            className={`min-h-[40px] cursor-pointer rounded-lg px-3 text-xs font-semibold transition-colors ${
              mode === 'practice'
                ? 'bg-[#1c273d] text-sky-300 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Endless #{practiceLevel} · {getEndlessDifficultyForLevel(practiceLevel).toUpperCase()}
          </button>
        </div>

        {/* Endless Difficulty Quick-Jump Bar */}
        {mode === 'practice' && (
          <div
            aria-label="Endless difficulty tier"
            className="grid grid-cols-4 gap-1.5"
          >
            {DIFFICULTY_TIERS.map(({ tier, label, activeClass }) => {
              const isActive = puzzle.difficulty === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => handleSelectPracticeTier(tier)}
                  className={`min-h-[34px] cursor-pointer rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                    isActive
                      ? activeClass
                      : 'border-[#1f2a3e] bg-[#0e1420] text-slate-400 hover:border-[#2c3b57] hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Unranked Daily Replay Banner */}
        {mode === 'daily' && replayingDaily && (
          <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
            <span>Unranked Replay (your official rank &amp; streak stay locked)</span>
            {todayResult && (
              <button
                type="button"
                onClick={() => {
                  loadBoardForPuzzle(generateDailyPuzzle(dateKey), todayResult);
                }}
                className="cursor-pointer font-semibold text-amber-300 underline-offset-2 hover:underline"
              >
                Exit
              </button>
            )}
          </div>
        )}

        {/* Telemetry Strip */}
        <section
          aria-label="Current vault telemetry"
          className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#1f2a3e] bg-[#101520] px-2.5 py-2 text-center"
        >
          <div>
            <div
              className={`font-mono-tabular text-sm font-bold ${
                moves > puzzle.par ? 'text-amber-300' : 'text-slate-100'
              }`}
            >
              {moves}
              <span className="text-xs font-normal text-slate-400">/{puzzle.par}</span>
            </div>
            <div className="text-[10px] tracking-wide text-slate-400 uppercase">
              Moves/Par
            </div>
          </div>

          <div>
            <div className="flex items-center justify-center gap-1 pt-0.5">
              {Array.from({ length: trace.totalTargets }).map((_, idx) => {
                const isLit = idx < trace.litTargetCount;
                return (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rotate-45 rounded-[2px] border transition-all duration-200 ${
                      trace.isSolved
                        ? 'scale-110 border-emerald-200 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                        : isLit
                          ? 'scale-105 border-amber-200 bg-amber-400 shadow-[0_0_7px_rgba(251,191,36,0.7)]'
                          : 'border-slate-600 bg-slate-800/80'
                    }`}
                  />
                );
              })}
            </div>
            <div className="mt-1 font-mono-tabular text-[10px] tracking-wide text-slate-400 uppercase">
              {trace.litTargetCount}/{trace.totalTargets} Locks
            </div>
          </div>

          <div>
            <div className="font-mono-tabular text-sm font-bold text-slate-100">
              {formatDuration(elapsedMs)}
            </div>
            <div className="text-[10px] tracking-wide text-slate-400 uppercase">
              Timer
            </div>
          </div>

          <div>
            <div className="flex items-center justify-center gap-0.5 font-mono-tabular text-sm font-bold text-amber-400">
              <FlameIcon className="h-3.5 w-3.5" />
              {stats.streak}
            </div>
            <div className="text-[10px] tracking-wide text-slate-400 uppercase">
              Streak
            </div>
          </div>
        </section>

        {/* Inline error notice if init failed */}
        {initError && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
            {initError}
          </div>
        )}

        {/* Fallback toast banner (only used outside Devvit client) */}
        {fallbackToast && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-center text-xs font-medium text-emerald-200"
          >
            {fallbackToast}
          </div>
        )}

        {/* 6x6 Precision Optical Board */}
        {loadingInit ? (
          <div
            aria-busy="true"
            className="mx-auto flex aspect-square w-full max-w-[420px] items-center justify-center rounded-2xl border border-[#223047] bg-[#101520]"
          >
            <div className="text-xs font-medium text-slate-400">
              Calibrating optical chamber...
            </div>
          </div>
        ) : (
          <VaultBoard
            puzzle={puzzle}
            orientations={orientations}
            visualAngles={visualAngles}
            trace={trace}
            locked={solved}
            hitStopActive={hitStopActive}
            hintRotatableIndex={hintRotatableIndex}
            shakeSignal={shakeSignal}
            onRotate={handleRotate}
            particleRef={particleRef}
          />
        )}

        {/* Bottom Tactile Control Dock */}
        <div className="flex items-center gap-2 pt-0.5">
          {!solved ? (
            <>
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#24324a] bg-[#121927] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1a2438] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <UndoIcon className="h-4 w-4" />
                Undo
              </button>

              <button
                type="button"
                onClick={handleReset}
                disabled={moves === 0}
                className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#24324a] bg-[#121927] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1a2438] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ResetIcon className="h-4 w-4" />
                Reset
              </button>

              {mode === 'practice' && (
                <>
                  <button
                    type="button"
                    onClick={handlePracticeHint}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
                  >
                    <HintBulbIcon className="h-4 w-4" />
                    Hint
                  </button>
                  <button
                    type="button"
                    onClick={handleNextPracticeLevel}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
                  >
                    Skip
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setVictoryOpen(true)}
                className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-400 px-3.5 text-xs font-bold text-[#061510] transition-colors hover:bg-emerald-300"
              >
                <ShareCommentIcon className="h-4 w-4" />
                {mode === 'daily' ? 'Results & Share' : 'Clear Summary'}
              </button>

              {mode === 'daily' && (
                <button
                  type="button"
                  onClick={handleReplayDaily}
                  className="flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#2a3852] bg-[#121927] px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1a2438]"
                >
                  <ResetIcon className="h-3.5 w-3.5" />
                  Replay
                </button>
              )}

              <button
                type="button"
                onClick={handleNextPracticeLevel}
                className="flex min-h-[46px] cursor-pointer items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25"
              >
                {mode === 'daily' ? 'Endless' : `Next #${practiceLevel + 1}`}
              </button>
            </>
          )}
        </div>

        {/* Subtle tactile legend footer */}
        <p className="text-center text-[11px] text-slate-400">
          Tap <span className="text-slate-200">mirrors</span> &amp;{' '}
          <span className="text-sky-300">cyan splitters</span> to route laser beams into all{' '}
          <span className="text-amber-300">{puzzle.targetCount} crystal receptors</span>.
        </p>
      </main>

      {/* Modals */}
      <VictorySheet
        open={victoryOpen}
        mode={mode}
        replayingDaily={replayingDaily}
        puzzleNumber={puzzle.puzzleNumber}
        dateKey={dateKey}
        moves={mode === 'daily' && !replayingDaily && todayResult ? todayResult.moves : moves}
        par={puzzle.par}
        elapsedMs={
          mode === 'daily' && !replayingDaily && todayResult
            ? todayResult.elapsedMs
            : elapsedMs
        }
        targetCount={puzzle.targetCount}
        litHistory={
          mode === 'daily' && !replayingDaily && todayResult
            ? todayResult.litHistory
            : litHistory
        }
        stats={stats}
        community={community}
        sharedToComments={Boolean(todayResult?.sharedToComments)}
        sharing={sharing}
        countdownLabel={countdownLabel}
        onShareToComments={() => {
          void handleShareToComments();
        }}
        onCopyShareText={handleCopyShareText}
        onOpenLeaderboard={openLeaderboard}
        onReplayDaily={handleReplayDaily}
        onPlayEndless={handleNextPracticeLevel}
        onClose={() => setVictoryOpen(false)}
      />

      <LeaderboardModal
        open={leaderboardOpen}
        loading={leaderboardLoading}
        error={leaderboardError}
        puzzleNumber={generateDailyPuzzle(dateKey).puzzleNumber}
        dateKey={dateKey}
        community={community}
        stats={stats}
        onRefresh={() => {
          void refreshLeaderboard();
        }}
        onClose={() => setLeaderboardOpen(false)}
      />

      <HowToPlayModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrismVaultApp />
  </StrictMode>
);
