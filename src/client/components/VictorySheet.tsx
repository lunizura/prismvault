import { useEffect, useState } from 'react';
import type { CommunitySnapshot, PlayerStats } from '../../shared/api.ts';
import {
  buildSpoilerFreeShareText,
  formatDuration,
  getParRatingLabel,
} from '../../shared/puzzle/share.ts';
import type { PuzzleMode } from '../../shared/puzzle/types.ts';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  FlameIcon,
  ShareCommentIcon,
  TrophyIcon,
} from './Icons.tsx';

type VictorySheetProps = {
  open: boolean;
  mode: PuzzleMode;
  replayingDaily: boolean;
  puzzleNumber: number;
  dateKey: string;
  moves: number;
  par: number;
  elapsedMs: number;
  targetCount: number;
  litHistory: readonly number[];
  stats: PlayerStats;
  community: CommunitySnapshot | null;
  sharedToComments: boolean;
  sharing: boolean;
  countdownLabel: string;
  onShareToComments: () => void;
  onCopyShareText: (text: string) => void;
  onOpenLeaderboard: () => void;
  onReplayDaily: () => void;
  onPlayEndless: () => void;
  onClose: () => void;
};

export function VictorySheet({
  open,
  mode,
  replayingDaily,
  puzzleNumber,
  dateKey,
  moves,
  par,
  elapsedMs,
  targetCount,
  litHistory,
  stats,
  community,
  sharedToComments,
  sharing,
  countdownLabel,
  onShareToComments,
  onCopyShareText,
  onOpenLeaderboard,
  onReplayDaily,
  onPlayEndless,
  onClose,
}: VictorySheetProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const rating = getParRatingLabel(moves, par);
  const totalPlayers = community?.totalPlayers ?? 1;
  const beatPercent = community?.beatPercent ?? null;
  const userRank = community?.userRank ?? null;

  const shareText = buildSpoilerFreeShareText({
    puzzleNumber,
    dateKey,
    moves,
    par,
    elapsedMs,
    targetCount,
    litHistory,
    streak: stats.streak,
    beatPercent,
    totalPlayers,
  });

  const handleCopy = () => {
    onCopyShareText(shareText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pv-victory-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="pv-sheet-enter flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-emerald-500/40 bg-[#101520] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top banner */}
        <div className="flex items-start justify-between border-b border-[#1f2a3e] bg-[#0e1b18] px-5 py-4">
          <div>
            <span className="inline-block rounded bg-emerald-400/15 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold tracking-wider text-emerald-300">
              {replayingDaily ? `${rating} · UNRANKED REPLAY` : rating}
            </span>
            <h2
              id="pv-victory-title"
              className="mt-1.5 text-lg font-bold text-slate-100"
            >
              {mode === 'daily'
                ? `Daily Vault #${puzzleNumber} Unlocked`
                : `Practice Vault #${puzzleNumber} Cleared`}
            </h2>
            {mode === 'daily' && (
              <p className="mt-0.5 text-xs text-emerald-200/80">
                {totalPlayers <= 1
                  ? 'You are the first Redditor to crack today’s vault!'
                  : beatPercent !== null
                    ? `Beat ${beatPercent}% of ${totalPlayers} players today${userRank ? ` (Rank #${userRank})` : ''}`
                    : `${totalPlayers} players unlocked today`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close results"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#1a2b27] hover:text-slate-100"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Core Run Metrics */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-[#223047] bg-[#0b1019] p-3">
              <div className="font-mono-tabular text-lg font-bold text-slate-100">
                {moves}
                <span className="text-xs font-normal text-slate-400">/{par}</span>
              </div>
              <div className="text-[11px] text-slate-400">Moves / Par</div>
            </div>
            <div className="rounded-xl border border-[#223047] bg-[#0b1019] p-3">
              <div className="font-mono-tabular text-lg font-bold text-slate-100">
                {formatDuration(elapsedMs)}
              </div>
              <div className="text-[11px] text-slate-400">Time</div>
            </div>
            <div className="rounded-xl border border-[#223047] bg-[#0b1019] p-3">
              <div className="flex items-center justify-center gap-1 font-mono-tabular text-lg font-bold text-amber-400">
                <FlameIcon className="h-4 w-4" />
                {mode === 'daily' ? stats.streak : stats.practiceSolved}
              </div>
              <div className="text-[11px] text-slate-400">
                {mode === 'daily' ? 'Day Streak' : 'Practice Cleared'}
              </div>
            </div>
          </div>

          {/* Daily Spoiler-Free Share Preview & Actions */}
          {mode === 'daily' ? (
            <>
              <div className="rounded-xl border border-[#223047] bg-[#0b1019] p-3.5">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Spoiler-free result card</span>
                  <span className="font-mono-tabular">Next vault in {countdownLabel}</span>
                </div>
                <pre className="whitespace-pre-wrap font-mono-tabular text-xs leading-relaxed text-slate-200">
                  {shareText}
                </pre>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onShareToComments}
                  disabled={sharing || sharedToComments}
                  className={`flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                    sharedToComments
                      ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-400 text-[#090c12] hover:bg-amber-300 disabled:opacity-60'
                  }`}
                >
                  {sharedToComments ? (
                    <>
                      <CheckIcon className="h-4 w-4" />
                      Shared to Comments
                    </>
                  ) : (
                    <>
                      <ShareCommentIcon className="h-4 w-4" />
                      {sharing ? 'Posting to Comments...' : 'Share Result to Comments'}
                    </>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#2a3852] bg-[#141c2b] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1d283d]"
                  >
                    {copied ? <CheckIcon className="h-3.5 w-3.5 text-emerald-400" /> : <CopyIcon className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy Grid'}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenLeaderboard}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#2a3852] bg-[#141c2b] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1d283d]"
                  >
                    <TrophyIcon className="h-3.5 w-3.5 text-amber-400" />
                    Top 10 Ranks
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onReplayDaily}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-[#2a3852] bg-[#141c2b] px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1d283d]"
                  >
                    Replay (Unranked)
                  </button>
                  <button
                    type="button"
                    onClick={onPlayEndless}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20"
                  >
                    Endless Mode
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onPlayEndless}
                className="flex min-h-[46px] w-full cursor-pointer items-center justify-center rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-[#061510] transition-colors hover:bg-emerald-300"
              >
                Next Endless Vault (#{puzzleNumber + 1})
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-xl border border-[#2a3852] bg-[#141c2b] px-4 text-xs font-semibold text-slate-200 transition-colors hover:bg-[#1d283d]"
              >
                Inspect Solved Beam
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
