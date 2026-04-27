import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import 'dotenv/config';

import { routes } from './routes/index.js';
import { setupScalar } from './config/scalar/index.js';
import { sessionMiddleware } from './middleware/session.js';
import { seedAdmin } from './db/seed.js';

type Variables = {
  user: any | null;
  session: any | null;
};

const app = new Hono<{ Variables: Variables }>();

// CORS configuration
app.use(
  '*',
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3001',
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

// Health check
app.get('/', (c) => {
  const user = c.get('user');
  return c.json({ 
    message: 'Electrical and Plumbing Services API',
    status: 'running',
    docs: '/docs',
    authenticated: !!user,
  });
});

// API Documentation with Scalar - must be after routes
setupScalar(app);

const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0'; // Important for Docker/Render

// Seed admin user on startup
seedAdmin().then(() => {
  console.log(`Server is running on http://localhost:${port}`);
  console.log(`API Documentation available at http://localhost:${port}/docs`);

  serve({
    fetch: app.fetch,
    port,
    hostname: host,
  });
});
