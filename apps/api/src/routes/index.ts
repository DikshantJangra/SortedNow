import { Hono } from 'hono';
import { authRoutes } from './auth.js';
import { apiRoutes } from './api.js';
import { adminRoutes } from './admin.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const routes = new Hono<{ Variables: Variables }>();

// Mount routes (auth routes are handled directly in index.ts)
routes.route('/admin', adminRoutes);
routes.route('/', apiRoutes);
