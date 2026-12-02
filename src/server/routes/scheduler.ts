import { Hono } from 'hono';
import { createScheduledDailyPost } from '../core/post.ts';

export const scheduler = new Hono();

scheduler.post('/daily-vault-post', async (c) => {
  try {
    const result = await createScheduledDailyPost();
    return c.json(
      {
        status: 'success',
        created: result.created,
        dateKey: result.dateKey,
        postId: result.postId,
      },
      200
    );
  } catch (error) {
    console.error('Scheduled daily-vault-post failed:', error);
    return c.json(
      {
        status: 'error',
        message: 'Failed to publish scheduled daily PrismVault post',
      },
      500
    );
  }
});
