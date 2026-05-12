import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import 'dotenv/config';

import { routes } from './routes/index.js';
import { setupScalar } from './config/scalar/index.js';
import { sessionMiddleware } from './middleware/session.js';
import { seedAdmin, seedTestUsers } from './db/seed.js';
import { startEngineerOfflineCron } from './lib/cron.js';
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
      process.env.CORS_ORIGIN || 'http://localhost:3001',
      'http://localhost:3000',
      'http://localhost:3001',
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

  // Handle custom code-based email verification
  if (c.req.path === '/api/auth/verify-email' && c.req.method === 'POST') {
    const verification = await import('./controllers/auth/verification.controller.js');
    return verification.EmailVerificationController.verifyEmailWithCode(c);
  }

  // Handle resend verification code
  if (c.req.path === '/api/auth/resend-verification' && c.req.method === 'POST') {
    const verification = await import('./controllers/auth/verification.controller.js');
    return verification.EmailVerificationController.resendVerificationCode(c);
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
    const fullPath = path.join(process.cwd(), 'uploads', filepath);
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

// Health check
app.get('/', (c) => {
  return c.json({
    message: 'Electrical and Plumbing Services API',
    status: 'running',
    docs: '/docs',
  });
});

// API Documentation with Scalar - must be after routes
setupScalar(app);

const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0'; // Important for Docker/Render

// Seed admin user on startup
seedAdmin().then(() => {
  // Seed test users (customer and engineer)
  return seedTestUsers();
}).then(() => {
  // Start cron jobs
  startEngineerOfflineCron();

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
