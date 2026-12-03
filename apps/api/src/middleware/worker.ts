import { isProfessional } from '../lib/roles.js';
import type { Context, Next } from 'hono';
import { logger } from '../lib/logger.js';
import { getDB } from '../db/index.js';

export async function workerMiddleware(c: Context, next: Next) {
  const user = c.get('user');
  
  if (!user) {
    logger.warn('Unauthorized access attempt - no user');
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  if (!isProfessional(user.role)) {
    logger.warn({ userId: user.id, role: user.role }, 'Forbidden access attempt - worker');
    return c.json({ error: 'Forbidden - Worker access required' }, 403);
  }
  
  // Update worker's online status and last activity
  try {
    const db = await getDB();
    const engineersCollection = db.collection('engineers');
    
    await engineersCollection.updateOne(
      { email: user.email },
      {
        $set: {
          isOnline: true,
          lastActivityAt: new Date(),
        },
      }
    );
    
    logger.debug({ email: user.email }, 'Worker activity tracked');
  } catch (error) {
    logger.error({ error, email: user.email }, 'Error tracking worker activity');
    // Don't block the request if activity tracking fails
  }
  
  logger.info({ userId: user.id, role: user.role }, 'Worker access granted');
  await next();
}