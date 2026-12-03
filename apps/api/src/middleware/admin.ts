import type { Context, Next } from 'hono';
import { logger } from '../lib/logger.js';

export async function adminMiddleware(c: Context, next: Next) {
  const user = c.get('user');
  
  if (!user) {
    logger.warn('Unauthorized access attempt - no user');
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  if (user.role !== 'admin') {
    logger.warn({ userId: user.id, role: user.role }, 'Forbidden access attempt - not admin');
    return c.json({ error: 'Forbidden - Admin access required' }, 403);
  }
  
  logger.info({ userId: user.id }, 'Admin access granted');
  await next();
}
