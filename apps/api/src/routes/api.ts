import { Hono } from 'hono';
import { UserController } from '../controllers/user.controller.js';
import { ServiceController } from '../controllers/service.controller.js';
import { CategoryController } from '../controllers/category.controller.js';
import { BookingController } from '../controllers/booking.controller.js';
import { ChatController } from '../controllers/chat.controller.js';
import { CustomAuthController } from '../controllers/auth/custom-auth.controller.js';
import { EmailVerificationController } from '../controllers/auth/verification.controller.js';
import { UploadController } from '../controllers/upload.controller.js';
import { WalletController } from '../controllers/wallet.controller.js';
import { QuotationController } from '../controllers/quotation.controller.js';
import { PaymentController } from '../controllers/payment.controller.js';
import { EngineerVerificationController } from '../controllers/engineer-verification.controller.js';
import { DashboardController } from '../controllers/dashboard.controller.js';
import { ComplaintController } from '../controllers/complaint.controller.js';
import { NotificationController } from '../controllers/notification.controller.js';
import { SubscriptionController } from '../controllers/subscription.controller.js';
import { authMiddleware } from '../middleware/auth.js';

type Variables = {
  user: any | null;
  session: any | null;
};

export const apiRoutes = new Hono<{ Variables: Variables }>();

// Custom auth routes (non-conflicting with Better Auth)
apiRoutes.post('/signup-with-role', CustomAuthController.signUpWithRole);

// Email verification routes (code-based) - require authentication
apiRoutes.post('/auth/verify-email', EmailVerificationController.verifyEmailWithCode);
apiRoutes.post('/auth/resend-verification', EmailVerificationController.resendVerificationCode);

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
apiRoutes.get('/user/bio-address', authMiddleware, UserController.getBioAndAddress);
apiRoutes.put('/user/bio-address', authMiddleware, UserController.updateBioAndAddress);

// Booking routes (authenticated users only)
apiRoutes.get('/bookings/available-engineers', authMiddleware, BookingController.getAvailableEngineers);
apiRoutes.post('/bookings', authMiddleware, BookingController.createBooking);
apiRoutes.get('/bookings', authMiddleware, BookingController.getUserBookings);
apiRoutes.put('/bookings/:id/select-engineer', authMiddleware, BookingController.selectEngineer);
apiRoutes.put('/bookings/:id/accept', authMiddleware, BookingController.acceptBooking);
apiRoutes.put('/bookings/:id/reject', authMiddleware, BookingController.rejectBooking);
apiRoutes.post('/bookings/:id/review', authMiddleware, BookingController.createReview);
apiRoutes.put('/bookings/:id/cancel', authMiddleware, BookingController.cancelBooking);

// Engineer verification routes (authenticated users only)
apiRoutes.post('/engineer/complete-profile', authMiddleware, EngineerVerificationController.completeProfile);
apiRoutes.put('/engineer/location', authMiddleware, EngineerVerificationController.updateLocation);
apiRoutes.get('/engineer/bookings', authMiddleware, EngineerVerificationController.getMyBookings);
apiRoutes.get('/engineer/bookings/:id', authMiddleware, EngineerVerificationController.getBookingDetails);

// Guarantor routes
apiRoutes.get('/guarantor/verify/:token', EngineerVerificationController.verifyGuarantor); // Public - no auth
apiRoutes.put('/engineer/guarantor', authMiddleware, EngineerVerificationController.updateGuarantorEmail);
apiRoutes.post('/engineer/guarantor/resend', authMiddleware, EngineerVerificationController.resendGuarantorVerification);

// Chat routes (authenticated users only)
apiRoutes.get('/chats', authMiddleware, ChatController.getUserChats);
apiRoutes.get('/chats/:chatId/messages', authMiddleware, ChatController.getChatMessages);
apiRoutes.put('/chats/:chatId/read', authMiddleware, ChatController.markMessagesAsRead);

// Wallet routes (authenticated users only)
apiRoutes.get('/wallet', authMiddleware, WalletController.getWallet);
apiRoutes.get('/wallet/balance', authMiddleware, WalletController.getBalance);
apiRoutes.get('/wallet/statistics', authMiddleware, WalletController.getStatistics);
apiRoutes.get('/wallet/transactions', authMiddleware, WalletController.getTransactions);
apiRoutes.post('/wallet/deposit/initialize', authMiddleware, WalletController.initializeDeposit);
apiRoutes.get('/wallet/deposit/verify/:reference', authMiddleware, WalletController.verifyDeposit);

// Bank account routes (authenticated users only)
apiRoutes.get('/wallet/banks', WalletController.getBanks); // Public - get list of banks
apiRoutes.post('/wallet/bank-account', authMiddleware, WalletController.addBankAccount);
apiRoutes.get('/wallet/bank-account', authMiddleware, WalletController.getBankAccount);
apiRoutes.put('/wallet/bank-account', authMiddleware, WalletController.updateBankAccount);

// Role-based wallet routes
apiRoutes.post('/wallet/withdraw', authMiddleware, WalletController.withdrawFunds); // Engineers only
apiRoutes.post('/wallet/top-up', authMiddleware, WalletController.topUpWallet); // Customers only

// Paystack webhook (no auth required - verified by signature)
apiRoutes.post('/webhooks/paystack', WalletController.paystackWebhook);

// Quotation routes (authenticated users only)
apiRoutes.post('/quotations', authMiddleware, QuotationController.createQuotation);
apiRoutes.get('/quotations/booking/:bookingId', authMiddleware, QuotationController.getQuotationByBooking);
apiRoutes.put('/quotations/:id/approve', authMiddleware, QuotationController.approveQuotation);
apiRoutes.put('/quotations/:id/reject', authMiddleware, QuotationController.rejectQuotation);
apiRoutes.put('/quotations/:id/revise', authMiddleware, QuotationController.reviseQuotation);

// Payment routes (authenticated users only)
apiRoutes.post('/payments/booking/:bookingId/pay', authMiddleware, PaymentController.payFromWallet);
apiRoutes.post('/payments/booking/:bookingId/release-escrow', authMiddleware, PaymentController.releaseEscrow);
apiRoutes.post('/payments/booking/:bookingId/refund-escrow', authMiddleware, PaymentController.refundEscrow);

// Dashboard routes (authenticated users only)
apiRoutes.get('/engineer/dashboard', authMiddleware, DashboardController.getEngineerDashboard);

// Admin routes - Engineer verification management
apiRoutes.get('/admin/engineers/pending', authMiddleware, EngineerVerificationController.getPendingVerifications);
apiRoutes.put('/admin/engineers/:engineerId/approve', authMiddleware, EngineerVerificationController.approveEngineer);
apiRoutes.put('/admin/engineers/:engineerId/reject', authMiddleware, EngineerVerificationController.rejectEngineer);

// Subscription routes
apiRoutes.get('/subscriptions/plans', SubscriptionController.getPlans); // Public
apiRoutes.get('/subscriptions/my', authMiddleware, SubscriptionController.getMySubscription);
apiRoutes.get('/subscriptions/history', authMiddleware, SubscriptionController.getHistory);
apiRoutes.post('/subscriptions/subscribe', authMiddleware, SubscriptionController.subscribe);
apiRoutes.get('/subscriptions/verify/:reference', authMiddleware, SubscriptionController.verifySubscription);
apiRoutes.put('/subscriptions/change-plan', authMiddleware, SubscriptionController.changePlan);
apiRoutes.put('/subscriptions/cancel', authMiddleware, SubscriptionController.cancelSubscription);
apiRoutes.put('/subscriptions/auto-renew', authMiddleware, SubscriptionController.toggleAutoRenew);
apiRoutes.get('/admin/subscriptions', authMiddleware, SubscriptionController.adminGetAll);

// Complaint routes (authenticated users only)
apiRoutes.post('/complaints', authMiddleware, ComplaintController.createComplaint);
apiRoutes.get('/complaints', authMiddleware, ComplaintController.getUserComplaints);
apiRoutes.get('/complaints/:id', authMiddleware, ComplaintController.getComplaintById);

// Notification routes (authenticated users only)
apiRoutes.get('/notifications', authMiddleware, NotificationController.getNotifications);
apiRoutes.put('/notifications/:id/read', authMiddleware, NotificationController.markAsRead);
apiRoutes.put('/notifications/read-all', authMiddleware, NotificationController.markAllAsRead);
apiRoutes.get('/notifications/settings', authMiddleware, NotificationController.getSettings);
apiRoutes.put('/notifications/settings', authMiddleware, NotificationController.updateSettings);
