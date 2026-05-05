import type { Context, Next } from 'hono';
import { logger } from '../lib/logger.js';

export async function workerMiddleware(c: Context, next: Next) {
  const user = c.get('user');
  
  if (!user) {
    logger.warn('Unauthorized access attempt - no user');
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  if (!['worker'].includes(user.role)) {
    logger.warn({ userId: user.id, role: user.role }, 'Forbidden access attempt -  worker');
    return c.json({ error: 'Forbidden - Worker or Admin access required' }, 403);
  }
  
  logger.info({ userId: user.id, role: user.role }, 'Worker/Admin access granted');
  await next();
}