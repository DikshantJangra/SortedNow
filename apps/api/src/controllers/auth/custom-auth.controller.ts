import { Context } from 'hono';
import { getAuth } from './better-auth.js';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';

export class CustomAuthController {
  // Custom sign-up that allows role selection
  static async signUpWithRole(c: Context) {
    try {
      const body = await c.req.json();
      const { email, password, name, phone, role = 'user' } = body;

      const validationError = ResponseHelper.validateRequired(
        { email, password, name },
        ['email', 'password', 'name']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Map user-friendly role labels to system roles
      const roleMapping: Record<string, string> = {
        'user': 'user',
        'worker': 'worker',
      };

      const systemRole = roleMapping[role];

      if (!systemRole) {
        return ResponseHelper.badRequest(c, 'Role must be one of: Hire a professional, Work as a Professional');
      }

      // Check if email already exists (case-insensitive)
      const db = await getDB();
      const usersCollection = db.collection('user');

      const normalizedEmail = email.toLowerCase();
      const existingUser = await usersCollection.findOne({
        email: { $regex: new RegExp(`^${normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
      });
      if (existingUser) {
        logger.warn({ email: normalizedEmail }, 'Attempted sign-up with existing email');
        return ResponseHelper.badRequest(c, 'Email already exists. Please use a different email or sign in.');
      }

      const auth = await getAuth();

      // First, create user with Better Auth (this will assign default role)
      const signUpResult: any = await auth.api.signUpEmail({
        body: {
          email: normalizedEmail,
          password,
          name,
          phone: phone || '',
        },
      });

      logger.info({
        signUpResult: {
          hasUser: !!signUpResult?.user,
          hasSession: !!signUpResult?.session,
          hasToken: !!signUpResult?.token,
          sessionKeys: signUpResult?.session ? Object.keys(signUpResult.session) : [],
          fullSignUpResult: signUpResult
        }
      }, 'Better Auth signUpEmail result');

      // If sign-up was successful, update the role and create wallet
      if (signUpResult && signUpResult.user) {
        const userId = signUpResult.user.id;

        // Update the user's role to the system role (use email - case insensitive)
        const updateResult = await usersCollection.updateOne(
          { email: { $regex: new RegExp(`^${normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } },
          {
            $set: {
              role: systemRole,
              updatedAt: new Date(),
            }
          }
        );

        logger.info({
          email: normalizedEmail,
          userRole: role,
          systemRole,
          userId,
          updateMatched: updateResult.matchedCount,
          updateModified: updateResult.modifiedCount
        }, 'User role update result');

        // Create wallet for the new user
        const walletsCollection = db.collection('wallets');
        const newWallet = {
          id: crypto.randomUUID(),
          userId,
          balance: 0,
          totalDeposits: 0,
          totalWithdrawals: 0,
          totalSpent: 0,
          currency: 'NGN',
          status: 'active',
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await walletsCollection.insertOne(newWallet);

        // Generate and store verification code
        const verificationCodesCollection = db.collection('verification_codes');
        const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        await verificationCodesCollection.insertOne({
          userId: userId,
          email: normalizedEmail,
          code: verificationCode,
          expiresAt,
          createdAt: new Date(),
        });

        // Send verification email with code
        const { sendEmail } = await import('../../lib/email/brevo.js');
        const { getVerificationEmailTemplate } = await import('../../lib/email/templates/verification.js');

        const html = getVerificationEmailTemplate(verificationCode, name);
        await sendEmail({
          to: normalizedEmail,
          subject: 'Your Verification Code',
          html,
        });

        logger.info({
          email: normalizedEmail,
          userRole: role,
          systemRole,
          userId,
          walletId: newWallet.id,
          verificationCode,
          token: signUpResult.token
        }, 'User created with custom role, wallet, and verification code sent');

        // Notify all admins of new user registration
        const { NotificationController } = await import('../notification.controller.js');
        const roleLabel = systemRole === 'worker' ? 'Pro Partner' : 'Home Owner';
        await NotificationController.notifyAdmins({
          type: 'merchantVerification',
          title: `New ${roleLabel} Registered`,
          message: `${name} (${normalizedEmail}) has signed up as a ${roleLabel}.`,
          relatedType: 'user',
          actionUrl: systemRole === 'worker' ? '/verification' : '/homeowners',
        });

        return ResponseHelper.created(c, {
          token: signUpResult.token || null, // Token is directly in signUpResult
        }, 'User created successfully. Verification code sent to your email.');
      }

      return ResponseHelper.serverError(c, 'Failed to create user');
    } catch (error: any) {
      logger.error({ error }, 'Error in custom sign-up');

      if (error.message?.includes('already exists') || error.message?.includes('duplicate')) {
        return ResponseHelper.badRequest(c, 'Email already exists. Please use a different email or sign in.');
      }

      return ResponseHelper.serverError(c, 'Failed to create user');
    }
  }
}
