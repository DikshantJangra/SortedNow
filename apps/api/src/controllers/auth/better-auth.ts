import { betterAuth } from 'better-auth';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { admin } from 'better-auth/plugins';
import { getDB, getClient } from '../../db/index.js';
import { sendEmail } from '../../lib/email/brevo.js';
import { getVerificationEmailTemplate } from '../../lib/email/templates/verification.js';
import { logger } from '../../lib/logger.js';

// Initialize auth with async database connection
const initAuth = async () => {
  const db = await getDB();
  const client = await getClient();

  logger.info('🔐 Initializing Better Auth with admin plugin');

  const authInstance = betterAuth({
    secret: process.env.BETTER_AUTH_SECRET || 'default-secret-change-in-production',
    baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
    trustedOrigins: [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:3001',
      ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(',').filter(Boolean) || []),
    ],
    database: mongodbAdapter(db, { client }),
    user: {
      additionalFields: {
        phone: {
          type: 'string',
          required: false,
          input: true, // Users can provide this during sign-up
        },
        role: {
          type: 'string',
          required: false,
          input: true, // Users CAN set this during sign-up
          defaultValue: 'user', // Default role for new users if not specified
        },
        image: {
          type: 'string',
          required: false,
          input: false, // Users can't set this during sign-up (profile only)
        },
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url, token }) => {
        logger.info({ email: user.email, token }, '🔔 Email verification triggered');

        // Extract 6-digit code from token (use last 6 characters)
        const code = token.slice(-6).toUpperCase();

        const html = getVerificationEmailTemplate(code, user.name);
        const result = await sendEmail({
          to: user.email,
          subject: 'Your Verification Code',
          html,
        });
        logger.info({ result, code }, '📬 Verification code sent');
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
    },
    socialProviders: {
      google: {
        prompt: "select_account",
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      },
    },
    plugins: [
      admin({
        defaultRole: 'user',
      }),
    ],
  });

  logger.info('✅ Better Auth initialized successfully with admin plugin');
  return authInstance;
};

// Export a promise that resolves to the auth instance
export const authPromise = initAuth();

// For convenience, export a function to get the auth instance
export const getAuth = async () => await authPromise;
