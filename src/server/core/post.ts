import { reddit, redis } from '@devvit/web/server';
import {
  getDailyDifficultyForDate,
  getDailyDifficultyLabel,
  getPuzzleNumber,
  getTodayDateKey,
} from '../../shared/puzzle/prng.ts';

function buildDailyPostTitle(dateKey: string): string {
  const puzzleNum = getPuzzleNumber(dateKey);
  const tier = getDailyDifficultyForDate(dateKey);
  if (tier === 'standard') {
    return `PrismVault #${puzzleNum}: Daily Laser Vault (${dateKey})`;
  }
  return `PrismVault #${puzzleNum}: ${getDailyDifficultyLabel(tier)} Laser Vault (${dateKey})`;
}

export const createPost = async (dateKey: string = getTodayDateKey()) => {
  const post = await reddit.submitCustomPost({
    title: buildDailyPostTitle(dateKey),
  });
  await redis.set(`daily:post:${dateKey}`, post.id);
  return post;
};

/**
 * Idempotent daily auto-poster invoked by the 00:00 UTC Devvit cron scheduler.
 * Ensures at most one scheduled post per UTC day and pins it to the top of the subreddit.
 */
export const createScheduledDailyPost = async () => {
  const dateKey = getTodayDateKey();
  const existingPostId = await redis.get(`daily:post:${dateKey}`);
  if (existingPostId) {
    return { created: false, postId: existingPostId, dateKey };
  }

  const post = await createPost(dateKey);
  try {
    await post.sticky();
  } catch (err) {
    // Non-fatal if subreddit sticky slots are restricted or full
    console.warn('Could not sticky scheduled PrismVault post:', err);
  }
  return { created: true, postId: post.id, dateKey };
};
