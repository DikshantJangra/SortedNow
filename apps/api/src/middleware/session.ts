import type { Context, Next } from 'hono';
import { getAuth } from '../controllers/auth/better-auth.js';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';

export async function sessionMiddleware(c: Context, next: Next) {
  const auth = await getAuth();

  // Try to get session from cookies first (Better Auth default)
  let session = await auth.api.getSession({ headers: c.req.raw.headers });

  // If no session from cookies, try Bearer token from Authorization header
  if (!session) {
    const authHeader = c.req.header('Authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7).trim(); // Remove 'Bearer ' prefix

      logger.info({ token, path: c.req.path }, 'Attempting to authenticate with Bearer token');

      try {
        // Query session directly from database
        const db = await getDB();
        const sessionCollection = db.collection('session');
        const usersCollection = db.collection('user');

        // Find session by token
        const sessionRecord = await sessionCollection.findOne({ token });

        logger.info({
          token,
          sessionFound: !!sessionRecord,
          sessionData: sessionRecord ? { userId: sessionRecord.userId, expiresAt: sessionRecord.expiresAt } : null
        }, 'Session lookup result');

        if (sessionRecord) {
          // Check if session is expired
          const now = new Date();
          const expiresAt = new Date(sessionRecord.expiresAt);
          const isExpired = expiresAt <= now;

          logger.info({
            now: now.toISOString(),
            expiresAt: expiresAt.toISOString(),
            isExpired
          }, 'Session expiration check');

          if (!isExpired) {
            // Get user by userId (Better Auth uses string 'id', not MongoDB '_id')
            let user = await usersCollection.findOne({ id: sessionRecord.userId });
            if (!user && sessionRecord.userId) {
              // Try finding by _id for legacy users
              try {
                const { ObjectId } = await import('mongodb');
                user = await usersCollection.findOne({ _id: new ObjectId(sessionRecord.userId) });
              } catch (e) {
                // Ignore error if it's not a valid ObjectId
              }
            }

            logger.info({
              userId: sessionRecord.userId,
              userFound: !!user,
              userName: user?.name
            }, 'User lookup result');

            if (user) {
              // Set session data (cast to any to avoid type issues)
              session = {
                user: user as any,
                session: sessionRecord as any,
              };

              logger.info({ userId: user.id, email: user.email }, 'Bearer token authentication successful');
            }
          } else {
            logger.warn({ token }, 'Session expired');
          }
        } else {
          logger.warn({ token }, 'Session not found in database');
        }
      } catch (error) {
        logger.error({ error, token }, 'Error fetching session from Bearer token');
      }
    }
  }

  if (!session) {
    c.set('user', null);
    c.set('session', null);
    await next();
    return;
  }

  // Normalize the user object so it always has a robust string 'id' field (checking both id and _id)
  const normalizedUser = {
    ...session.user,
    id: session.user.id || (session.user as any)._id?.toString() || '',
  };

  c.set('user', normalizedUser);
  c.set('session', session.session);
  await next();
}
