import { Hono } from 'hono';
import { UserController } from '../controllers/user.controller.js';
import { ServiceController } from '../controllers/service.controller.js';
import { BookingController } from '../controllers/booking.controller.js';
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

// Authenticated user routes
apiRoutes.put('/user/password', authMiddleware, UserController.updatePassword);
apiRoutes.get('/user/profile', authMiddleware, UserController.getProfile);
apiRoutes.put('/user/profile', authMiddleware, UserController.updateProfile);

// Booking routes (authenticated users only)
apiRoutes.post('/bookings', authMiddleware, BookingController.createBooking);
apiRoutes.get('/bookings', authMiddleware, BookingController.getUserBookings);
apiRoutes.put('/bookings/:id/cancel', authMiddleware, BookingController.cancelBooking);
