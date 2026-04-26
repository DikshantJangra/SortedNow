import { apiReference } from '@scalar/hono-api-reference';
import type { Hono } from 'hono';
import { authPaths } from './auth';

export function setupScalar(app: Hono) {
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
      defaultOpenAllTags: true,
      expandAllResponses: true,
      layout: 'modern',
      theme: 'deepSpace',
      defaultOpenFirstTag: false,
      hideClientButton: false,
      showSidebar: true,
      showDeveloperTools: 'never',
      showToolbar: false,
      operationTitleSource: 'summary',
      persistAuth: false,
      isEditable: false,
      hideModels: false,
      hideTestRequestButton: false,
      hideSearch: false,
      showOperationId: false,
      hideDarkModeToggle: false,
      withDefaultFonts: true,
      expandAllModelSections: false,
      hideDownloadButton: false,
    })
  );

  // OpenAPI spec endpoint
  app.get('/openapi.json', (c) => {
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
