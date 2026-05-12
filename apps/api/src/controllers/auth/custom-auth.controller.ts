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

      // Validate role
      const validRoles = ['Hire a professional', 'Work as a Professional'];
      if (!validRoles.includes(role)) {
        return ResponseHelper.badRequest(c, `User must be one of: 'Hire a professional', 'Work as a Professional'`);
      }

      // Check if email already exists
      const db = await getDB();
      const usersCollection = db.collection('user');
      
      const existingUser = await usersCollection.findOne({ email });
      if (existingUser) {
        logger.warn({ email }, 'Attempted sign-up with existing email');
        return ResponseHelper.badRequest(c, 'Email already exists. Please use a different email or sign in.');
      }

      const auth = await getAuth();

      // First, create user with Better Auth (this will assign default role)
      const signUpResult: any = await auth.api.signUpEmail({
        body: {
          email,
          password,
          name,
          phone: phone || '',
        },
      });

      // If sign-up was successful, update the role and create wallet
      if (signUpResult && signUpResult.user) {
        const userId = signUpResult.user.id;

        // Update the user's role
        await usersCollection.updateOne(
          { email },
          { 
            $set: { 
              role,
              updatedAt: new Date(),
            } 
          }
        );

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

        logger.info({ email, role, userId, walletId: newWallet.id }, 'User created with custom role and wallet');

        return ResponseHelper.created(c, null, 'User created successfully. Verification email sent.');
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