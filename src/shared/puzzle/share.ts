import { getDailyDifficultyForDate, getDailyDifficultyLabel } from './prng.ts';

export type ShareGridInput = {
  puzzleNumber: number;
  dateKey: string;
  moves: number;
  par: number;
  elapsedMs: number;
  targetCount: number;
  /** Number of targets lit after each move (length === moves). */
  litHistory: readonly number[];
  streak: number;
  beatPercent: number | null;
  totalPlayers: number;
};

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getParRatingLabel(moves: number, par: number): string {
  if (moves <= par) return 'PAR PERFECT';
  if (moves === par + 1) return 'SHARP';
  if (moves <= par + 3) return 'CLEAN';
  return 'UNLOCKED';
}

/**
 * Generates a 100% spoiler-free emoji progression grid for Reddit comments.
 * Displays move-by-move receptor charge progression without revealing mirror positions or beam paths.
 */
export function buildSpoilerFreeShareText(input: ShareGridInput): string {
  const {
    puzzleNumber,
    dateKey,
    moves,
    par,
    elapsedMs,
    targetCount,
    litHistory,
    streak,
    beatPercent,
    totalPlayers,
  } = input;

  const rating = getParRatingLabel(moves, par);
  const timeStr = formatDuration(elapsedMs);
  const parBadge = moves <= par ? `${moves}/${par} Par` : `${moves} moves (Par ${par})`;

  const statParts: string[] = [parBadge, timeStr];
  if (streak > 0) {
    statParts.push(`${streak}d streak`);
  }
  if (totalPlayers <= 1) {
    statParts.push('First unlock today');
  } else if (beatPercent !== null) {
    statParts.push(`Beat ${beatPercent}%`);
  }

  // Build spoiler-free move-by-move charge rows (cap at 8 visible rows so comments stay tidy)
  const history =
    litHistory.length > 0 ? litHistory : [targetCount];
  const maxRows = 8;
  const displayed =
    history.length <= maxRows
      ? history
      : [...history.slice(0, maxRows - 1), history[history.length - 1] ?? targetCount];

  const rows: string[] = displayed.map((lit, idx) => {
    const isFinalRow = idx === displayed.length - 1 && lit >= targetCount;
    const cells: string[] = [];
    for (let t = 0; t < targetCount; t++) {
      if (isFinalRow) {
        cells.push('🟩');
      } else if (t < lit) {
        cells.push('🟧');
      } else {
        cells.push('⬛');
      }
    }
    const moveNum =
      history.length > maxRows && idx === displayed.length - 1
        ? history.length
        : idx + 1;
    const isOverPar = moveNum > par;
    const marker = isFinalRow ? ' 🔓' : isOverPar ? ' ▫️' : ' ⚡';
    return `${cells.join('')}${marker}`;
  });

  const omittedNote =
    history.length > maxRows
      ? `\n... (+${history.length - maxRows} steps)`
      : '';

  const tier = getDailyDifficultyForDate(dateKey);
  const tierTag = tier === 'standard' ? '' : ` · ${getDailyDifficultyLabel(tier)}`;

  return [
    `**PrismVault #${puzzleNumber}** (${dateKey}${tierTag}) | ${rating}`,
    statParts.join(' · '),
    '',
    ...rows,
    ...(omittedNote ? [omittedNote.trim()] : []),
  ].join('\n');
}
