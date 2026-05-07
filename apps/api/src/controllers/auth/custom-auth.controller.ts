import { Context } from 'hono';
import { getAuth } from './better-auth.js';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';
import { WalletController } from '../wallet.controller.js';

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
        return ResponseHelper.badRequest(c, `User must be one of: ${validRoles.join(', ')}`);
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
      const signUpResult = await auth.api.signUpEmail({
        body: {
          email,
          password,
          name,
          phone: phone || '',
        },
      } as any);

      // If sign-up was successful, update the role in the database
      if (signUpResult) {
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
        const walletResult = await WalletController.createWallet(signUpResult.user.id, email);
        if (!walletResult.success) {
          logger.warn({ email, userId: signUpResult.user.id }, 'Failed to create wallet for new user');
        }

        logger.info({ email, role, walletCreated: walletResult.success }, 'User created with custom role and wallet');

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