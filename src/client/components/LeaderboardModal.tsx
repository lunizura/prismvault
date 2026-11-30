import { useEffect } from 'react';
import type { CommunitySnapshot, PlayerStats } from '../../shared/api.ts';
import { formatDuration } from '../../shared/puzzle/share.ts';
import { CloseIcon, FlameIcon, TrophyIcon } from './Icons.tsx';

type LeaderboardModalProps = {
  open: boolean;
  loading: boolean;
  error: string | null;
  puzzleNumber: number;
  dateKey: string;
  community: CommunitySnapshot | null;
  stats: PlayerStats;
  onRefresh: () => void;
  onClose: () => void;
};

export function LeaderboardModal({
  open,
  loading,
  error,
  puzzleNumber,
  dateKey,
  community,
  stats,
  onRefresh,
  onClose,
}: LeaderboardModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parRate =
    stats.totalSolved > 0
      ? Math.round((stats.parCount / stats.totalSolved) * 100)
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pv-lb-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="pv-sheet-enter flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#2a364d] bg-[#101520] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1f2a3e] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <TrophyIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 id="pv-lb-title" className="text-base font-semibold text-slate-100">
                Daily Vault #{puzzleNumber} Ranks
              </h2>
              <p className="font-mono-tabular text-xs text-slate-400">{dateKey} UTC</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#1a2438] hover:text-slate-100"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Personal Stats Strip */}
          <div className="grid grid-cols-4 gap-2 rounded-xl border border-[#202b40] bg-[#0b1019] p-3 text-center">
            <div>
              <div className="flex items-center justify-center gap-1 font-mono-tabular text-base font-bold text-amber-400">
                <FlameIcon className="h-3.5 w-3.5" />
                {stats.streak}
              </div>
              <div className="text-[11px] text-slate-400">Streak</div>
            </div>
            <div>
              <div className="font-mono-tabular text-base font-bold text-slate-100">
                {stats.bestStreak}
              </div>
              <div className="text-[11px] text-slate-400">Best</div>
            </div>
            <div>
              <div className="font-mono-tabular text-base font-bold text-slate-100">
                {stats.totalSolved}
              </div>
              <div className="text-[11px] text-slate-400">Daily</div>
            </div>
            <div>
              <div className="font-mono-tabular text-base font-bold text-emerald-400">
                {stats.totalSolved > 0 ? `${parRate}%` : '--'}
              </div>
              <div className="text-[11px] text-slate-400">Par Rate</div>
            </div>
          </div>

          {/* Community Summary */}
          {community && community.totalPlayers > 0 && (
            <div className="flex items-center justify-between rounded-xl border border-[#202b40] bg-[#141c2b] px-4 py-2.5 text-xs text-slate-300">
              <span>
                <strong className="font-mono-tabular text-slate-100">
                  {community.totalPlayers}
                </strong>{' '}
                {community.totalPlayers === 1 ? 'Redditor' : 'Redditors'} unlocked
              </span>
              {community.averageMoves !== null && (
                <span className="font-mono-tabular text-slate-400">
                  Avg {community.averageMoves} moves
                </span>
              )}
            </div>
          )}

          {/* Top 10 List with Loading / Error / Empty States */}
          {loading ? (
            <div className="space-y-2 py-4" aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-11 animate-pulse rounded-lg bg-[#162033]"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-4 text-center">
              <p className="text-sm text-rose-200">{error}</p>
              <button
                type="button"
                onClick={onRefresh}
                className="mt-3 min-h-[44px] cursor-pointer rounded-lg bg-[#1d283d] px-4 text-xs font-semibold text-slate-100 transition-colors hover:bg-[#273652]"
              >
                Retry
              </button>
            </div>
          ) : !community || community.leaderboard.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2b3850] bg-[#0c111b] px-4 py-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                No unlocks recorded yet today.
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Solve today’s laser vault to claim the #1 spot on the subreddit leaderboard.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#202b40]">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#141c2b] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">#</th>
                    <th className="px-3 py-2.5 font-medium">Redditor</th>
                    <th className="px-3 py-2.5 text-right font-medium">Moves</th>
                    <th className="px-3 py-2.5 text-right font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a2438] bg-[#0c111b]">
                  {community.leaderboard.map((entry) => (
                    <tr
                      key={`${entry.rank}-${entry.username}`}
                      className={
                        entry.isCurrentUser ? 'bg-amber-500/12 text-amber-200' : 'text-slate-200'
                      }
                    >
                      <td className="font-mono-tabular px-3 py-2.5 text-xs font-semibold">
                        {entry.rank === 1 ? (
                          <span className="text-amber-400">01</span>
                        ) : entry.rank === 2 ? (
                          <span className="text-slate-200">02</span>
                        ) : entry.rank === 3 ? (
                          <span className="text-orange-300">03</span>
                        ) : (
                          <span className="text-slate-400">
                            {String(entry.rank).padStart(2, '0')}
                          </span>
                        )}
                      </td>
                      <td className="max-w-[160px] truncate px-3 py-2.5 text-xs font-medium">
                        u/{entry.username}
                        {entry.isCurrentUser && (
                          <span className="ml-1.5 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 text-right text-xs font-semibold">
                        {entry.moves}
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 text-right text-xs text-slate-400">
                        {formatDuration(entry.elapsedMs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
