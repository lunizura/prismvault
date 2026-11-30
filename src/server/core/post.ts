import { reddit } from '@devvit/web/server';
import { getPuzzleNumber, getTodayDateKey } from '../../shared/puzzle/prng.ts';

export const createPost = async () => {
  const dateKey = getTodayDateKey();
  const puzzleNum = getPuzzleNumber(dateKey);
  return await reddit.submitCustomPost({
    title: `PrismVault #${puzzleNum}: Daily Laser Vault (${dateKey})`,
  });
};
