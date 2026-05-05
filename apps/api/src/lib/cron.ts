import { getDB } from '../db/index.js';
import { logger } from './logger.js';

// Cron job to mark engineers as offline if inactive for more than 5 minutes
export async function startEngineerOfflineCron() {
  const INTERVAL = 5 * 60 * 1000; // 5 minutes in milliseconds
  const INACTIVITY_THRESHOLD = 5 * 60 * 1000; // 5 minutes

  setInterval(async () => {
    try {
      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const fiveMinutesAgo = new Date(Date.now() - INACTIVITY_THRESHOLD);

      // Find engineers who are online but haven't been active in the last 5 minutes
      const result = await engineersCollection.updateMany(
        {
          isOnline: true,
          lastActivityAt: { $lt: fiveMinutesAgo },
        },
        {
          $set: {
            isOnline: false,
          },
        }
      );

      if (result.modifiedCount > 0) {
        logger.info({ count: result.modifiedCount }, 'Engineers marked as offline due to inactivity');
      }
    } catch (error) {
      logger.error({ error }, 'Error in engineer offline cron job');
    }
  }, INTERVAL);

  logger.info('Engineer offline cron job started (runs every 5 minutes)');
}
