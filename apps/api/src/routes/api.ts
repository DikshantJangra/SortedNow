import { Hono } from 'hono';
import { UserController } from '../controllers/user.controller.js';
import { ServiceController } from '../controllers/service.controller.js';
import { CategoryController } from '../controllers/category.controller.js';
import { BookingController } from '../controllers/booking.controller.js';
import { ChatController } from '../controllers/chat.controller.js';
import { CustomAuthController } from '../controllers/auth/custom-auth.controller.js';
import { UploadController } from '../controllers/upload.controller.js';
import { WalletController } from '../controllers/wallet.controller.js';
import { authMiddleware } from '../middleware/auth.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const apiRoutes = new Hono<{ Variables: Variables }>();

// Custom auth routes (non-conflicting with Better Auth)
apiRoutes.post('/signup-with-role', CustomAuthController.signUpWithRole);

// File upload routes (authenticated users only)
apiRoutes.get('/upload/config', authMiddleware, UploadController.getUppyConfig);
apiRoutes.post('/upload', authMiddleware, UploadController.uploadFile);
apiRoutes.delete('/upload', authMiddleware, UploadController.deleteFile);

// Public routes - Get categories and services
apiRoutes.get('/categories', CategoryController.getAllCategories);
apiRoutes.get('/services', ServiceController.getAllServices);
apiRoutes.get('/categories/:categoryId/services', ServiceController.getServicesByCategory);

// Authenticated user routes
apiRoutes.put('/user/password', authMiddleware, UserController.updatePassword);
apiRoutes.get('/user/profile', authMiddleware, UserController.getProfile);
apiRoutes.put('/user/profile', authMiddleware, UserController.updateProfile);

// Booking routes (authenticated users only)
apiRoutes.get('/bookings/available-engineers', authMiddleware, BookingController.getAvailableEngineers);
apiRoutes.post('/bookings', authMiddleware, BookingController.createBooking);
apiRoutes.get('/bookings', authMiddleware, BookingController.getUserBookings);
apiRoutes.put('/bookings/:id/select-engineer', authMiddleware, BookingController.selectEngineer);
apiRoutes.post('/bookings/:id/review', authMiddleware, BookingController.createReview);
apiRoutes.put('/bookings/:id/cancel', authMiddleware, BookingController.cancelBooking);

// Chat routes (authenticated users only)
apiRoutes.get('/chats', authMiddleware, ChatController.getUserChats);
apiRoutes.get('/chats/:chatId/messages', authMiddleware, ChatController.getChatMessages);
apiRoutes.put('/chats/:chatId/read', authMiddleware, ChatController.markMessagesAsRead);

// Wallet routes (authenticated users only)
apiRoutes.get('/wallet', authMiddleware, WalletController.getWallet);
apiRoutes.get('/wallet/balance', authMiddleware, WalletController.getBalance);
apiRoutes.get('/wallet/statistics', authMiddleware, WalletController.getStatistics);
apiRoutes.get('/wallet/transactions', authMiddleware, WalletController.getTransactions);


import { Hono } from 'hono';
import { WalletController } from '../controllers/wallet.controller.js';

const wallet = new Hono();

// Get user wallet
wallet.get('/', WalletController.getWallet);

// Get wallet balance
wallet.get('/balance', WalletController.getBalance);

// Get wallet statistics
wallet.get('/statistics', WalletController.getStatistics);

// Get transaction history
wallet.get('/transactions', WalletController.getTransactions);

export { wallet };
