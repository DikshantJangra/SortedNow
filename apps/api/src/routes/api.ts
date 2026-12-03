import { adminMiddleware } from '../middleware/admin.js';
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
import { EngineerProfileController } from '../controllers/engineer/profile.controller.js';
import { sendEmail } from '../lib/email/brevo.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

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
apiRoutes.put('/bookings/:id/cancel', authMiddleware, BookingController.cancelBooking);
apiRoutes.get('/bookings/:id/engineer-location', authMiddleware, BookingController.getEngineerLocation);
apiRoutes.post('/bookings/:id/review', authMiddleware, BookingController.createReview);
apiRoutes.get('/bookings/:id', authMiddleware, BookingController.getUserBookingById);

// Engineer verification routes (authenticated users only)
apiRoutes.post('/engineer/complete-profile', authMiddleware, EngineerVerificationController.completeProfile);
apiRoutes.patch('/engineer/profile/services', authMiddleware, EngineerProfileController.updateServices);
apiRoutes.put('/engineer/location', authMiddleware, EngineerVerificationController.updateLocation);
apiRoutes.get('/engineer/bookings', authMiddleware, EngineerVerificationController.getMyBookings);
apiRoutes.get('/engineer/bookings/:id', authMiddleware, EngineerVerificationController.getBookingDetails);
apiRoutes.put('/engineer/bookings/:id/status', authMiddleware, EngineerVerificationController.updateBookingStatus);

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
apiRoutes.delete('/wallet/bank-account', authMiddleware, WalletController.removeBankAccount);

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
apiRoutes.post('/payments/booking/:bookingId/refund-escrow', adminMiddleware, PaymentController.refundEscrow);

// Dashboard routes (authenticated users only)
apiRoutes.get('/engineer/dashboard', authMiddleware, DashboardController.getEngineerDashboard);

// Admin routes - Engineer verification management (handled in admin.ts)

// Subscription routes
apiRoutes.get('/subscriptions/my', authMiddleware, SubscriptionController.getMySubscription);
apiRoutes.get('/subscriptions/history', authMiddleware, SubscriptionController.getHistory);
apiRoutes.post('/subscriptions/subscribe', authMiddleware, SubscriptionController.subscribe);
apiRoutes.get('/subscriptions/verify/:reference', authMiddleware, SubscriptionController.verifySubscription);
apiRoutes.put('/subscriptions/change-plan', authMiddleware, SubscriptionController.changePlan);
apiRoutes.put('/subscriptions/cancel', authMiddleware, SubscriptionController.cancelSubscription);
apiRoutes.put('/subscriptions/auto-renew', authMiddleware, SubscriptionController.toggleAutoRenew);
apiRoutes.get('/admin/subscriptions', authMiddleware, SubscriptionController.adminGetAll);

// Admin invite route
apiRoutes.post('/admin/invite', authMiddleware, async (c) => {
  try {
    const user = c.get('user');
    if (user?.role !== 'admin') return ResponseHelper.forbidden(c, 'Admin access required');

    const { email, role = 'Hire a professional', redirectUrl } = await c.req.json();
    if (!email) return ResponseHelper.badRequest(c, 'Email is required');

    const roleLabel = role === 'Work as a Professional' ? 'Pro Partner' : 'Home Owner';
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3001').replace(/\/$/, '');
    const inviteUrl = redirectUrl || `${frontendUrl}/register`;

    await sendEmail({
      to: email,
      subject: `You've been invited to join SortedNow as a ${roleLabel}`,
      html: `
        <div style="font-family: Inter, sans-serif; max-width: 480px; margin: 0 auto; padding: 32px; background: #fff; border-radius: 16px; border: 1px solid #e4e4e7;">
          <img src="${frontendUrl}/logo.svg" alt="SortedNow" style="height: 40px; margin-bottom: 24px;" />
          <h2 style="color: #1d1d1f; font-size: 20px; font-weight: 700; margin-bottom: 8px;">You've been invited to SortedNow</h2>
          <p style="color: #52525b; font-size: 14px; line-height: 1.6; margin-bottom: 24px;">
            <strong>${user.name || 'The SortedNow team'}</strong> has invited you to join SortedNow as a <strong>${roleLabel}</strong>.
          </p>
          <a href="${inviteUrl}" style="display: inline-block; background: #E8470E; color: #fff; font-size: 14px; font-weight: 600; padding: 12px 28px; border-radius: 10px; text-decoration: none;">Accept Invitation</a>
          <p style="color: #a1a1aa; font-size: 12px; margin-top: 24px;">If you didn't expect this invitation, you can ignore this email.</p>
        </div>
      `
    });

    logger.info({ invitedBy: user.id, email, role }, 'Invite sent');
    return ResponseHelper.ok(c, null, 'Invitation sent successfully');
  } catch (error) {
    logger.error({ error }, 'Error sending invite');
    return ResponseHelper.serverError(c, 'Failed to send invitation');
  }
});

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
