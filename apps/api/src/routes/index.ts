import { Hono } from 'hono';
import { authRoutes } from './auth.js';
import { apiRoutes } from './api.js';
import { testEmailRoutes } from './test-email.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const routes = new Hono<{ Variables: Variables }>();

// Mount all routes
routes.route('/auth', authRoutes);
routes.route('/test', testEmailRoutes);
routes.route('/', apiRoutes);
