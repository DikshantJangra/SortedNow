import pino from 'pino';
import { createWriteStream } from 'fs';
import { join } from 'path';

// Create logs directory if it doesn't exist
const logsDir = join(process.cwd(), 'logs');

export const logger = pino({
  level: 'info',
  transport: {
    targets: [
      {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
        level: 'info',
      },
      {
        target: 'pino/file',
        options: {
          destination: join(logsDir, 'app.log'),
          mkdir: true,
        },
        level: 'info',
      },
    ],
  },
});
