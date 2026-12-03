import { betterAuth } from 'better-auth';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { admin } from 'better-auth/plugins';
import { getDB, getClient } from '../../db/index.js';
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
      'http://localhost:3002',
      'http://localhost:3003',
      'http://localhost:3001',
      'http://localhost:3001',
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
          input: false,
        },
        bio: {
          type: 'string',
          required: false,
          input: true,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      sendResetPassword: async ({ user, url }) => {
        try {
          const { sendEmail } = await import('../../lib/email/brevo.js');
          const { getResetPasswordEmailTemplate } = await import('../../lib/email/templates/reset-password.js');

          // Extract the token from the Better Auth URL and build a clean frontend URL.
          // Better Auth URL format: <baseURL>/api/auth/reset-password/<token>?callbackURL=...
          // We want the email to show: <frontendURL>/reset-password?token=<token>
          const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3001').replace(/\/$/, '');
          const tokenMatch = url.match(/\/reset-password\/([^?]+)/);
          const token = tokenMatch?.[1];
          const finalUrl = token
            ? `${frontendUrl}/reset-password?token=${token}`
            : url; // fallback to raw url if parsing fails

          const html = getResetPasswordEmailTemplate(finalUrl, user.name);
          await sendEmail({
            to: user.email,
            subject: 'Reset Your Password',
            html,
          });
          logger.info({ email: user.email }, '🔑 Password reset email sent successfully via Better Auth');
        } catch (error) {
          logger.error({ error, email: user.email }, '❌ Failed to send password reset email via Better Auth');
        }
      },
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
