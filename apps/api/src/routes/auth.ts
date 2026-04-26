import { Hono } from 'hono';
import { getAuth } from '../controllers/auth/better-auth.js';

export const authRoutes = new Hono();

// Better Auth handler for all auth routes
authRoutes.on(['POST', 'GET'], '/*', async (c) => {
  const auth = await getAuth();
  return auth.handler(c.req.raw);
});
