import { apiReference } from '@scalar/hono-api-reference';
import type { Hono } from 'hono';
import { authPaths } from './auth.js';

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
        description: 'API for managing electrical and plumbing services and  booking ',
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
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
          },
        },
      },
    });
  });
}
