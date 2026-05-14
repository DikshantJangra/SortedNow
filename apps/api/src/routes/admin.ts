import { Hono } from 'hono';
import { adminMiddleware } from '../middleware/admin.js';
import { UserController } from '../controllers/user.controller.js';
import { CategoryController } from '../controllers/category.controller.js';
import { ServiceController } from '../controllers/service.controller.js';
import { EngineerController } from '../controllers/engineer.controller.js';
import { BookingController } from '../controllers/booking.controller.js';
import { EngineerVerificationController } from '../controllers/engineer-verification.controller.js';
import { ComplaintController } from '../controllers/complaint.controller.js';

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

// Service management routes
adminRoutes.get('/services', ServiceController.getAllServices);
adminRoutes.get('/services/:id', ServiceController.getServiceById);
adminRoutes.post('/services', ServiceController.createService);
adminRoutes.put('/services/:id', ServiceController.updateService);
adminRoutes.delete('/services/:id', ServiceController.deleteService);

// Engineer management routes
adminRoutes.get('/engineers', EngineerController.getAllEngineers);
adminRoutes.get('/engineers/pending', EngineerVerificationController.getPendingVerifications);
adminRoutes.get('/engineers/:id', EngineerController.getEngineerById);
adminRoutes.post('/engineers', EngineerController.createEngineer);
adminRoutes.put('/engineers/:id', EngineerController.updateEngineer);
adminRoutes.put('/engineers/:engineerId/approve', EngineerVerificationController.approveEngineer);
adminRoutes.put('/engineers/:engineerId/reject', EngineerVerificationController.rejectEngineer);
adminRoutes.delete('/engineers/:id', EngineerController.deleteEngineer);

// Booking management routes
adminRoutes.get('/bookings', BookingController.getAllBookings);
adminRoutes.get('/bookings/:id', BookingController.getBookingById);
adminRoutes.put('/bookings/:id/status', BookingController.updateBookingStatus);
adminRoutes.put('/bookings/:id/engineers', BookingController.assignEngineers);

// Engineer verification routes (moved to /api/admin/engineers/* in api.ts)
// These routes are now handled in api.ts for consistency

// Complaint management routes
adminRoutes.get('/complaints', ComplaintController.getAllComplaints);
adminRoutes.get('/complaints/:id', ComplaintController.getComplaintById);
adminRoutes.put('/complaints/:id/respond', ComplaintController.respondToComplaint);
