import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  ApiErrorResponse,
  CommunitySnapshot,
  InitPayload,
  ShareRequest,
  ShareResponse,
  SolveRequest,
  SolveResponse,
  SplashStatsPayload,
} from '../../shared/api.ts';
import {
  buildSpoilerFreeShareText,
  generateDailyPuzzle,
  generatePracticePuzzle,
  getPuzzleNumber,
  getTodayDateKey,
  isValidDateKey,
  tracePuzzle,
  type MirrorOrientation,
} from '../../shared/puzzle/index.ts';
import {
  getCommunitySnapshot,
  getDailySolveRecord,
  getPlayerStats,
  markDailyShared,
  recordDailySolve,
  recordPracticeSolve,
} from '../core/storage.ts';

export const api = new Hono();

async function resolveUsername(): Promise<string> {
  try {
    const name = await reddit.getCurrentUsername();
    if (name && name.trim().length > 0) {
      return name.trim();
    }
  } catch (err) {
    console.warn('Unable to resolve current Reddit username:', err);
  }
  return context.userId ? `redditor_${context.userId.slice(-6)}` : 'anonymous';
}

function parseOrientations(raw: unknown, expectedLen: number): MirrorOrientation[] | null {
  if (!Array.isArray(raw) || raw.length !== expectedLen) return null;
  const out: MirrorOrientation[] = [];
  for (const item of raw) {
    if (item === 0 || item === 1) {
      out.push(item);
    } else {
      return null;
    }
  }
  return out;
}

api.get('/splash-stats', async (c) => {
  try {
    const dateKey = getTodayDateKey();
    const puzzle = generateDailyPuzzle(dateKey);
    const username = await resolveUsername();

    const [stats, todayRecord, community] = await Promise.all([
      getPlayerStats(username),
      getDailySolveRecord(dateKey, username),
      getCommunitySnapshot(dateKey, username),
    ]);

    return c.json<SplashStatsPayload>({
      dateKey,
      puzzleNumber: puzzle.puzzleNumber,
      username,
      totalSolvesToday: community.totalPlayers,
      userStreak: stats.streak,
      alreadySolvedToday: todayRecord !== null,
      todayMoves: todayRecord ? todayRecord.moves : null,
      todayPar: puzzle.par,
    });
  } catch (error) {
    console.error('GET /api/splash-stats error:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to load daily vault stats' },
      500
    );
  }
});

api.get('/init', async (c) => {
  try {
    const postId = context.postId ?? 'local-preview';
    const dateKey = getTodayDateKey();
    const puzzleNumber = getPuzzleNumber(dateKey);
    const username = await resolveUsername();

    const [stats, todayResult, community] = await Promise.all([
      getPlayerStats(username),
      getDailySolveRecord(dateKey, username),
      getCommunitySnapshot(dateKey, username),
    ]);

    return c.json<InitPayload>({
      dateKey,
      puzzleNumber,
      username,
      postId,
      stats,
      todayResult,
      community,
    });
  } catch (error) {
    console.error('GET /api/init error:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to initialize PrismVault' },
      500
    );
  }
});

api.get('/leaderboard', async (c) => {
  try {
    const requestedDate = c.req.query('date');
    const dateKey =
      requestedDate && isValidDateKey(requestedDate)
        ? requestedDate
        : getTodayDateKey();
    const username = await resolveUsername();
    const snapshot = await getCommunitySnapshot(dateKey, username);
    return c.json<CommunitySnapshot>(snapshot);
  } catch (error) {
    console.error('GET /api/leaderboard error:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to fetch leaderboard' },
      500
    );
  }
});

api.post('/solve', async (c) => {
  try {
    const body = await c.req.json<SolveRequest>();
    const username = await resolveUsername();

    const mode = body.mode === 'practice' ? 'practice' : 'daily';
    const moves = Math.max(1, Math.min(999, Math.round(Number(body.moves) || 0)));
    const elapsedMs = Math.max(
      250,
      Math.min(3_600_000, Math.round(Number(body.elapsedMs) || 1000))
    );
    const litHistory = Array.isArray(body.litHistory)
      ? body.litHistory
          .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
          .slice(0, 100)
      : [];

    if (mode === 'practice') {
      const level = Math.max(1, Math.floor(Number(body.practiceLevel) || 1));
      const puzzle = generatePracticePuzzle(level);
      const orientations = parseOrientations(body.orientations, puzzle.rotatables.length);
      if (!orientations) {
        return c.json<ApiErrorResponse>(
          { status: 'error', message: 'Invalid mirror configuration' },
          400
        );
      }

      const trace = tracePuzzle(puzzle, orientations);
      if (!trace.isSolved) {
        return c.json<ApiErrorResponse>(
          { status: 'error', message: 'Submitted board does not unlock all receptors' },
          400
        );
      }

      const stats = await recordPracticeSolve(username);
      return c.json<SolveResponse>({
        ok: true,
        mode: 'practice',
        alreadyRecorded: false,
        stats,
        todayResult: null,
        community: null,
      });
    }

    // Daily mode: always verify against today's deterministic daily puzzle
    const serverDateKey = getTodayDateKey();
    const puzzle = generateDailyPuzzle(serverDateKey);
    const orientations = parseOrientations(body.orientations, puzzle.rotatables.length);
    if (!orientations) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Invalid mirror configuration for daily vault' },
        400
      );
    }

    const trace = tracePuzzle(puzzle, orientations);
    if (!trace.isSolved) {
      return c.json<ApiErrorResponse>(
        { status: 'error', message: 'Submitted solution does not unlock today’s vault' },
        400
      );
    }

    const verifiedMoves = Math.max(puzzle.par, moves);
    const result = await recordDailySolve({
      dateKey: serverDateKey,
      username,
      moves: verifiedMoves,
      par: puzzle.par,
      elapsedMs,
      litHistory,
    });

    return c.json<SolveResponse>({
      ok: true,
      mode: 'daily',
      alreadyRecorded: result.alreadyRecorded,
      stats: result.stats,
      todayResult: result.record,
      community: result.community,
    });
  } catch (error) {
    console.error('POST /api/solve error:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to verify and record vault solve' },
      500
    );
  }
});

api.post('/share', async (c) => {
  try {
    const body = await c.req.json<ShareRequest>();
    const username = await resolveUsername();
    const dateKey =
      body.dateKey && isValidDateKey(body.dateKey) ? body.dateKey : getTodayDateKey();
    const puzzle = generateDailyPuzzle(dateKey);

    const [record, stats, community] = await Promise.all([
      getDailySolveRecord(dateKey, username),
      getPlayerStats(username),
      getCommunitySnapshot(dateKey, username),
    ]);

    const moves = record ? record.moves : Math.max(puzzle.par, Math.round(body.moves || puzzle.par));
    const elapsedMs = record ? record.elapsedMs : Math.max(500, Math.round(body.elapsedMs || 1000));
    const litHistory =
      record && record.litHistory.length > 0
        ? record.litHistory
        : Array.isArray(body.litHistory)
          ? body.litHistory
          : [puzzle.targetCount];

    const shareText = buildSpoilerFreeShareText({
      puzzleNumber: puzzle.puzzleNumber,
      dateKey,
      moves,
      par: puzzle.par,
      elapsedMs,
      targetCount: puzzle.targetCount,
      litHistory,
      streak: stats.streak,
      beatPercent: community.beatPercent,
      totalPlayers: community.totalPlayers,
    });

    if (record?.sharedToComments) {
      return c.json<ShareResponse>({
        ok: true,
        alreadyShared: true,
        commentId: null,
        sharedAs: 'clipboard-only',
        shareText,
        message: 'Already posted to today’s comments. Result copied for sharing.',
      });
    }

    const postId = context.postId;
    if (!postId) {
      return c.json<ShareResponse>({
        ok: true,
        alreadyShared: false,
        commentId: null,
        sharedAs: 'clipboard-only',
        shareText,
        message: 'Copied spoiler-free result to clipboard.',
      });
    }

    // Attempt posting as the logged-in user first; gracefully fall back to app account during playtesting
    try {
      const comment = await reddit.submitComment({
        id: postId,
        text: shareText,
        runAs: 'USER',
      });
      await markDailyShared(dateKey, username);
      return c.json<ShareResponse>({
        ok: true,
        alreadyShared: false,
        commentId: comment.id,
        sharedAs: 'user',
        shareText,
        message: 'Posted your spoiler-free vault grid to the comments!',
      });
    } catch (userCommentErr) {
      console.warn('submitComment(runAs: USER) unavailable, trying APP fallback:', userCommentErr);
      try {
        const attributedText = `u/${username} unlocked the vault:\n\n${shareText}`;
        const comment = await reddit.submitComment({
          id: postId,
          text: attributedText,
          runAs: 'APP',
        });
        await markDailyShared(dateKey, username);
        return c.json<ShareResponse>({
          ok: true,
          alreadyShared: false,
          commentId: comment.id,
          sharedAs: 'app',
          shareText,
          message: 'Posted your spoiler-free vault grid to the comments!',
        });
      } catch (appCommentErr) {
        console.error('Both USER and APP comment share failed:', appCommentErr);
        return c.json<ShareResponse>({
          ok: true,
          alreadyShared: false,
          commentId: null,
          sharedAs: 'clipboard-only',
          shareText,
          message: 'Could not post comment right now. Result ready to paste!',
        });
      }
    }
  } catch (error) {
    console.error('POST /api/share error:', error);
    return c.json<ApiErrorResponse>(
      { status: 'error', message: 'Failed to prepare share result' },
      500
    );
  }
});
