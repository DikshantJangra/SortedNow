import type { Context, Next } from 'hono';
import { getAuth } from '../controllers/auth/better-auth.js';

export async function sessionMiddleware(c: Context, next: Next) {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  
  if (!session) {
    c.set('user', null);
    c.set('session', null);
    await next();
    return;
  }
  
  c.set('user', session.user);
  c.set('session', session.session);
  await next();
}
