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
        description: `
# API Documentation

API for managing electrical and plumbing services with Better Auth and Admin features.

## Real-Time Chat (Socket.IO)

This API includes a real-time chat system using Socket.IO for bidirectional communication between customers and workers.

**Socket.IO Server:** \`ws://localhost:3000\`

**Documentation:** See \`SOCKET_IO_DOCUMENTATION.md\` in the project root for complete Socket.IO event reference, examples, and integration guide.

**Key Features:**
- Real-time messaging
- Typing indicators
- Read receipts
- Online/offline status
- Message history with pagination

**Quick Start:**
\`\`\`javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000');
socket.emit('join', userId);
socket.emit('join_chat', chatId);
socket.on('receive_message', (message) => {
  console.log('New message:', message);
});
\`\`\`

For REST API endpoints related to chat, see the **Chat** section below.
        `,
      },
      servers: [
        {
          url: process.env.BETTER_AUTH_URL || 'http://localhost:3000',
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
        ...authPaths,
        ...userPaths,
        ...uploadPaths,
        ...adminPaths,
        ...categoryPaths,
        ...servicePaths,
        ...engineerPaths,
        ...bookingPaths,
        ...chatPaths,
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
