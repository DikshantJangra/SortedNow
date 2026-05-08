import { apiReference } from '@scalar/hono-api-reference';
import { authPaths } from './auth.js';
import { adminPaths } from './admin.js';
import { userPaths } from './user.js';
import { categoryPaths } from './category.js';
import { servicePaths } from './service.js';
import { engineerPaths } from './engineer.js';
import { bookingPaths } from './booking.js';
import { chatPaths } from './chat.js';
import { uploadPaths } from './upload.js';
import { walletPaths } from './wallet.js';
import { quotationPaths } from './quotation.js';
import { engineerVerificationPaths } from './engineer-verification.js';

export function setupScalar(app: any) {
  app.get(
    '/docs',
    apiReference({
      spec: {
        url: '/openapi.json',
      },
      authentication: {
        preferredSecurityScheme: 'bearerAuth',
        http: {
          bearer: {
            token: '',
          },
        },
      },
      layout: 'modern',
      theme: 'deepSpace',
    })
  );

  // OpenAPI spec endpoint
  app.get('/openapi.json', (c: any) => {
    return c.json({
      openapi: '3.1.0',
      info: {
        title: 'Electrical and Plumbing Services API',
        version: '1.0.0',
        description: `API for managing electrical and plumbing services with Better Auth and Admin features.`,
      },
      servers: [
        {
          url: 'http://localhost:3000',
          description: 'Production server',
        },
        {
          url: 'http://localhost:3000',
          description: 'Development server',
        },
      ],
      paths: {
        '/': {
          get: {
            summary: 'Health check',
            responses: {
              '200': {
                description: 'API is running',
              },
            },
          },
        },
        // Authentication
        ...authPaths,
        // File Upload
        ...uploadPaths,
        // User Management
        ...userPaths,
        // Categories & Services
        ...categoryPaths,
        ...servicePaths,
        // Engineer
        ...engineerPaths,
        ...engineerVerificationPaths,
        // Bookings
        ...bookingPaths,
        // Chat
        ...chatPaths,
        // Wallet & Payments
        ...walletPaths,
        ...quotationPaths,
        // Admin
        ...adminPaths,
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            description: 'Enter your JWT token from sign-in response',
          },
        },
      },
    });
  });
}
