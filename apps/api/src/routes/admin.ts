import { Hono } from 'hono';
import { adminMiddleware } from '../middleware/admin.js';
import { UserController } from '../controllers/user.controller.js';
import { CategoryController } from '../controllers/category.controller.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const adminRoutes = new Hono<{ Variables: Variables }>();

// Apply admin middleware to all routes
adminRoutes.use('*', adminMiddleware);

// User management routes
adminRoutes.get('/users', UserController.getAllUsers);
adminRoutes.get('/users/:id', UserController.getUserById);
adminRoutes.post('/users', UserController.createUser);
adminRoutes.put('/users/:id', UserController.updateUser);
adminRoutes.post('/users/:id/ban', UserController.banUser);

// Category management routes
adminRoutes.get('/categories', CategoryController.getAllCategories);
adminRoutes.get('/categories/:id', CategoryController.getCategoryById);
adminRoutes.post('/categories', CategoryController.createCategory);
adminRoutes.put('/categories/:id', CategoryController.updateCategory);
adminRoutes.delete('/categories/:id', CategoryController.deleteCategory);
