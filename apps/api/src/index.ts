import './lib/env.js'; // must stay first
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { bodyLimit } from 'hono/body-limit';
import 'dotenv/config';

import { routes } from './routes/index.js';
import { setupScalar } from './config/scalar/index.js';
import { sessionMiddleware } from './middleware/session.js';
import { seedAdmin, seedCategoriesAndServices, seedTestUsers } from './db/seed.js';
import { startEngineerOfflineCron, startSubscriptionCron, startPaymentVerificationCron } from './lib/cron.js';
import { setupSocketIO } from './lib/socket.js';

type Variables = {
  user: any | null;
  session: any | null;
};

const app = new Hono<{ Variables: Variables }>();

// CORS configuration
app.use(
  '*',
  cors({
    origin: [
      ...(process.env.CORS_ORIGIN || 'http://localhost:3001').split(','),
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:3002',
      'http://localhost:3003',
    ],
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['POST', 'GET', 'OPTIONS', 'PUT', 'DELETE'],
    exposeHeaders: ['Content-Length'],
    maxAge: 600,
    credentials: true,
  })
);

// Logger middleware
app.use('*', logger());

// Increase body size limit to 50MB for file uploads
app.use('*', bodyLimit({
  maxSize: 50 * 1024 * 1024, // 50MB
  onError: (c) => c.json({ success: false, error: 'File too large. Maximum size is 50MB.' }, 413),
}));

// Session middleware
app.use('*', sessionMiddleware);

// Routes
app.route('/api', routes);

// Better Auth routes (must be mounted directly for OAuth to work)
app.on(['POST', 'GET'], '/api/auth/*', async (c) => {
  // Block the default sign-up route - users must use custom sign-up
  if (c.req.path === '/api/auth/sign-up/email' && c.req.method === 'POST') {
    return c.json({
      success: false,
      error: 'This sign-up endpoint is disabled. Please use /api/signup-with-role instead',
    }, 403);
  }

  const { getAuth } = await import('./controllers/auth/better-auth.js');
  const auth = await getAuth();
  return auth.handler(c.req.raw);
});

// Serve uploaded files
app.get('/uploads/*', async (c) => {
  const filepath = c.req.path.replace('/uploads/', '');
  const { readFile } = await import('fs/promises');
  const path = await import('path');

  try {
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    const fullPath = path.resolve(uploadsDir, filepath);
    if (!fullPath.startsWith(uploadsDir + path.sep)) return c.notFound();
    const file = await readFile(fullPath);
    const ext = path.extname(filepath).toLowerCase();

    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';

    return new Response(file, {
      headers: {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=31536000',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (error: any) {
    console.error('Error serving file:', error);
    return c.json({
      success: false,
      error: 'File not found',
      path: filepath
    }, 404);
  }
});

// Liveness probe for the host
app.get('/health', (c) => c.json({ status: 'ok' }));

// Health check
app.get('/', (c) => {
  return c.json({
    message: 'SortedNow API',
    status: 'running',
    docs: '/docs',
  });
});

// API Documentation with Scalar - must be after routes
setupScalar(app);

const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0'; // Important for Docker/Render

// Seed admin user on startup
seedAdmin().then(async () => {
  // Seed test users (customer and engineer)
  await seedCategoriesAndServices()
  // Demo accounts have known passwords: opt in only
  if (process.env.SEED_TEST_USERS === 'true') return seedTestUsers();

}).then(() => {
  // Start cron jobs
  startEngineerOfflineCron();
  startSubscriptionCron();
  startPaymentVerificationCron();

  console.log(`Server is running on http://localhost:${port}`);
  console.log(`API Documentation available at http://localhost:${port}/docs`);

  // Start Hono server
  const server = serve({
    fetch: app.fetch,
    port,
    hostname: host,
  });

  // Setup Socket.IO on the same server
  setupSocketIO(server);

  console.log(`Socket.IO server running`);
});
