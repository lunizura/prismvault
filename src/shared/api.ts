import type { MirrorOrientation, PuzzleMode } from './puzzle/types';

export type PlayerStats = {
  streak: number;
  bestStreak: number;
  totalSolved: number;
  practiceSolved: number;
  parCount: number;
  lastSolvedDate: string | null;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  moves: number;
  elapsedMs: number;
  isCurrentUser: boolean;
};

export type DailySolveRecord = {
  dateKey: string;
  moves: number;
  par: number;
  elapsedMs: number;
  litHistory: number[];
  solvedAt: number;
  sharedToComments: boolean;
};

export type CommunitySnapshot = {
  dateKey: string;
  totalPlayers: number;
  parSolves: number;
  averageMoves: number | null;
  leaderboard: LeaderboardEntry[];
  userRank: number | null;
  beatPercent: number | null;
};

export type InitPayload = {
  dateKey: string;
  puzzleNumber: number;
  username: string;
  postId: string;
  stats: PlayerStats;
  todayResult: DailySolveRecord | null;
  community: CommunitySnapshot;
};

export type SplashStatsPayload = {
  dateKey: string;
  puzzleNumber: number;
  username: string;
  totalSolvesToday: number;
  userStreak: number;
  alreadySolvedToday: boolean;
  todayMoves: number | null;
  todayPar: number;
};

export type SolveRequest = {
  mode: PuzzleMode;
  dateKey?: string;
  practiceLevel?: number;
  moves: number;
  elapsedMs: number;
  orientations: MirrorOrientation[];
  litHistory: number[];
};

export type SolveResponse = {
  ok: true;
  mode: PuzzleMode;
  alreadyRecorded: boolean;
  stats: PlayerStats;
  todayResult: DailySolveRecord | null;
  community: CommunitySnapshot | null;
};

export type ShareRequest = {
  dateKey: string;
  moves: number;
  elapsedMs: number;
  litHistory: number[];
};

export type ShareResponse = {
  ok: true;
  alreadyShared: boolean;
  commentId: string | null;
  sharedAs: 'user' | 'app' | 'clipboard-only';
  shareText: string;
  message: string;
};

export type ApiErrorResponse = {
  status: 'error';
  message: string;
};
