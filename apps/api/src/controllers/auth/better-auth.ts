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
      sendOnSignUp: false, // Disable automatic sending - we'll handle it manually
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user }) => {
        // This won't be called since sendOnSignUp is false
        logger.info({ email: user.email }, '🔔 Email verification skipped (handled manually)');
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false, // We handle verification manually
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
