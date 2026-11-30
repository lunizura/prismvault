import { redis } from '@devvit/web/server';
import type {
  CommunitySnapshot,
  DailySolveRecord,
  LeaderboardEntry,
  PlayerStats,
} from '../../shared/api.ts';
import { getPreviousDateKey } from '../../shared/puzzle/prng.ts';

const SCORE_MOVE_WEIGHT = 1_000_000;
const MAX_STORED_ELAPSED_MS = 999_999;

export function leaderboardKey(dateKey: string): string {
  return `leaderboard:${dateKey}`;
}

function dailyMetaKey(dateKey: string): string {
  return `daily:meta:${dateKey}`;
}

function dailySolveKey(dateKey: string, username: string): string {
  return `daily:solve:${dateKey}:${username}`;
}

function playerStatsKey(username: string): string {
  return `player:${username}:stats`;
}

export function encodeLeaderboardScore(moves: number, elapsedMs: number): number {
  const safeMoves = Math.max(1, Math.min(999, Math.round(moves)));
  const safeMs = Math.max(0, Math.min(MAX_STORED_ELAPSED_MS, Math.round(elapsedMs)));
  return safeMoves * SCORE_MOVE_WEIGHT + safeMs;
}

export function decodeLeaderboardScore(score: number): {
  moves: number;
  elapsedMs: number;
} {
  const safeScore = Math.max(0, Math.round(score));
  const moves = Math.floor(safeScore / SCORE_MOVE_WEIGHT);
  const elapsedMs = safeScore % SCORE_MOVE_WEIGHT;
  return { moves, elapsedMs };
}

function parseIntSafe(raw: string | undefined, fallback = 0): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function getPlayerStats(username: string): Promise<PlayerStats> {
  const raw = await redis.hGetAll(playerStatsKey(username));
  return {
    streak: parseIntSafe(raw['streak'], 0),
    bestStreak: parseIntSafe(raw['bestStreak'], 0),
    totalSolved: parseIntSafe(raw['totalSolved'], 0),
    practiceSolved: parseIntSafe(raw['practiceSolved'], 0),
    parCount: parseIntSafe(raw['parCount'], 0),
    lastSolvedDate: raw['lastSolvedDate'] ? raw['lastSolvedDate'] : null,
  };
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function getDailySolveRecord(
  dateKey: string,
  username: string
): Promise<DailySolveRecord | null> {
  const raw = await redis.get(dailySolveKey(dateKey, username));
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      isRecordObject(parsed) &&
      typeof parsed['dateKey'] === 'string' &&
      typeof parsed['moves'] === 'number' &&
      typeof parsed['par'] === 'number' &&
      typeof parsed['elapsedMs'] === 'number'
    ) {
      const litHistoryRaw = Array.isArray(parsed['litHistory']) ? parsed['litHistory'] : [];
      const litHistory: number[] = litHistoryRaw.filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v)
      );
      return {
        dateKey: parsed['dateKey'],
        moves: parsed['moves'],
        par: parsed['par'],
        elapsedMs: parsed['elapsedMs'],
        litHistory,
        solvedAt:
          typeof parsed['solvedAt'] === 'number' ? parsed['solvedAt'] : Date.now(),
        sharedToComments: Boolean(parsed['sharedToComments']),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getCommunitySnapshot(
  dateKey: string,
  username: string
): Promise<CommunitySnapshot> {
  const lbKey = leaderboardKey(dateKey);
  const [topRaw, totalPlayers, userRankRaw, meta] = await Promise.all([
    redis.zRange(lbKey, 0, 9, { by: 'rank' }),
    redis.zCard(lbKey),
    redis.zRank(lbKey, username),
    redis.hGetAll(dailyMetaKey(dateKey)),
  ]);

  const leaderboard: LeaderboardEntry[] = topRaw.map((item, idx) => {
    const decoded = decodeLeaderboardScore(item.score);
    return {
      rank: idx + 1,
      username: item.member,
      moves: decoded.moves,
      elapsedMs: decoded.elapsedMs,
      isCurrentUser: item.member === username,
    };
  });

  const userRank = userRankRaw !== undefined ? userRankRaw + 1 : null;
  let beatPercent: number | null = null;
  if (userRank !== null && totalPlayers > 0) {
    if (totalPlayers === 1) {
      beatPercent = 100;
    } else {
      const playersBehind = totalPlayers - userRank;
      beatPercent = Math.round((playersBehind / (totalPlayers - 1)) * 100);
    }
  }

  const metaSolves = parseIntSafe(meta['solves'], totalPlayers);
  const effectiveSolves = Math.max(totalPlayers, metaSolves);
  const totalMoves = parseIntSafe(meta['totalMoves'], 0);
  const parSolves = parseIntSafe(meta['parSolves'], 0);
  const averageMoves =
    effectiveSolves > 0 && totalMoves > 0
      ? Number((totalMoves / effectiveSolves).toFixed(1))
      : null;

  return {
    dateKey,
    totalPlayers: effectiveSolves,
    parSolves,
    averageMoves,
    leaderboard,
    userRank,
    beatPercent,
  };
}

export async function recordDailySolve(params: {
  dateKey: string;
  username: string;
  moves: number;
  par: number;
  elapsedMs: number;
  litHistory: number[];
}): Promise<{
  alreadyRecorded: boolean;
  stats: PlayerStats;
  record: DailySolveRecord;
  community: CommunitySnapshot;
}> {
  const { dateKey, username, moves, par, elapsedMs, litHistory } = params;

  const existing = await getDailySolveRecord(dateKey, username);
  if (existing) {
    const [stats, community] = await Promise.all([
      getPlayerStats(username),
      getCommunitySnapshot(dateKey, username),
    ]);
    return {
      alreadyRecorded: true,
      stats,
      record: existing,
      community,
    };
  }

  const record: DailySolveRecord = {
    dateKey,
    moves,
    par,
    elapsedMs,
    litHistory: litHistory.slice(0, 100),
    solvedAt: Date.now(),
    sharedToComments: false,
  };

  const currentStats = await getPlayerStats(username);
  const yesterdayKey = getPreviousDateKey(dateKey);

  let nextStreak = 1;
  if (currentStats.lastSolvedDate === dateKey) {
    nextStreak = Math.max(1, currentStats.streak);
  } else if (currentStats.lastSolvedDate === yesterdayKey) {
    nextStreak = currentStats.streak + 1;
  }

  const nextStats: PlayerStats = {
    streak: nextStreak,
    bestStreak: Math.max(currentStats.bestStreak, nextStreak),
    totalSolved: currentStats.totalSolved + 1,
    practiceSolved: currentStats.practiceSolved,
    parCount: currentStats.parCount + (moves <= par ? 1 : 0),
    lastSolvedDate: dateKey,
  };

  const score = encodeLeaderboardScore(moves, elapsedMs);
  const metaKey = dailyMetaKey(dateKey);

  await Promise.all([
    redis.set(dailySolveKey(dateKey, username), JSON.stringify(record)),
    redis.zAdd(leaderboardKey(dateKey), { member: username, score }),
    redis.hIncrBy(metaKey, 'solves', 1),
    redis.hIncrBy(metaKey, 'totalMoves', moves),
    moves <= par ? redis.hIncrBy(metaKey, 'parSolves', 1) : Promise.resolve(0),
    redis.hSet(playerStatsKey(username), {
      streak: String(nextStats.streak),
      bestStreak: String(nextStats.bestStreak),
      totalSolved: String(nextStats.totalSolved),
      practiceSolved: String(nextStats.practiceSolved),
      parCount: String(nextStats.parCount),
      lastSolvedDate: dateKey,
    }),
  ]);

  const community = await getCommunitySnapshot(dateKey, username);
  return {
    alreadyRecorded: false,
    stats: nextStats,
    record,
    community,
  };
}

export async function recordPracticeSolve(username: string): Promise<PlayerStats> {
  const key = playerStatsKey(username);
  await redis.hIncrBy(key, 'practiceSolved', 1);
  return await getPlayerStats(username);
}

export async function markDailyShared(
  dateKey: string,
  username: string
): Promise<DailySolveRecord | null> {
  const existing = await getDailySolveRecord(dateKey, username);
  if (!existing) return null;
  if (existing.sharedToComments) return existing;

  const updated: DailySolveRecord = {
    ...existing,
    sharedToComments: true,
  };
  await redis.set(dailySolveKey(dateKey, username), JSON.stringify(updated));
  return updated;
}
