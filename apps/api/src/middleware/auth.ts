import type { Context, Next } from 'hono';

export async function authMiddleware(c: Context, next: Next) {
  const user = c.get('user');
  
  if (!user) {
    return c.json({ error: 'Unauthorized - Please sign in' }, 401);
  }
  
  await next();
}
