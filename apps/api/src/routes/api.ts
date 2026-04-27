import { Hono } from 'hono';
import { getDB } from '../db/index.js';
import { UserController } from '../controllers/user.controller.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const apiRoutes = new Hono<{ Variables: Variables }>();

// Get all services
apiRoutes.get('/services', async (c) => {
  const db = await getDB();
  const services = await db.collection('services').find().toArray();
  return c.json({ services });
});

// Create a service (protected route)
apiRoutes.post('/services', async (c) => {
  const user = c.get('user');
  
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  const body = await c.req.json();
  const db = await getDB();
  const result = await db.collection('services').insertOne({
    ...body,
    createdAt: new Date(),
  });
  
  return c.json({ 
    message: 'Service created', 
    data: { _id: result.insertedId, ...body } 
  }, 201);
});

// User password update (authenticated users only)
apiRoutes.put('/user/password', UserController.updatePassword);
