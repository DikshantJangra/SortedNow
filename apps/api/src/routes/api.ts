import { Hono } from 'hono';
import { UserController } from '../controllers/user.controller.js';
import { ServiceController } from '../controllers/service.controller.js';
import { authMiddleware } from '../middleware/auth.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const apiRoutes = new Hono<{ Variables: Variables }>();

// Public routes - Get services
apiRoutes.get('/services', ServiceController.getAllServices);
apiRoutes.get('/services/:id', ServiceController.getServiceById);
apiRoutes.get('/categories/:categoryId/services', ServiceController.getServicesByCategory);

// User password update (authenticated users only)
apiRoutes.put('/user/password', authMiddleware, UserController.updatePassword);
