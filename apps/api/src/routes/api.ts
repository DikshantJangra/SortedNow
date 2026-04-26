import { Hono } from 'hono';
import { getDB } from '../db/index.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const apiRoutes = new Hono<{ Variables: Variables }>();

