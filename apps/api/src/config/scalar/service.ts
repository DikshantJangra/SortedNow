export const servicePaths = {
  '/api/services': {
    get: {
      summary: 'Get all services',
      tags: ['Services'],
      parameters: [
        {
          name: 'categoryId',
          in: 'query',
          schema: { type: 'string' },
          description: 'Filter by category ID (optional)',
        },
      ],
      responses: {
        '200': {
          description: 'List of services',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  services: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        name: { type: 'string' },
                        description: { type: 'string' },
                        price: { type: 'number' },
                        categoryId: { type: 'string' },
                        duration: { type: 'number', description: 'Duration in minutes' },
                        image: { type: 'string' },
                        isActive: { type: 'boolean' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/services/{id}': {
    get: {
      summary: 'Get service by ID',
      tags: ['Services'],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Service ID',
        },
      ],
      responses: {
        '200': {
          description: 'Service details',
        },
        '404': { description: 'Service not found' },
      },
    },
  },
  '/api/categories/{categoryId}/services': {
    get: {
      summary: 'Get services by category',
      tags: ['Services'],
      parameters: [
        {
          name: 'categoryId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Category ID',
        },
      ],
      responses: {
        '200': {
          description: 'Services in category',
        },
        '404': { description: 'Category not found' },
      },
    },
  },
  '/api/admin/services': {
    get: {
      summary: 'Get all services (Admin)',
      tags: ['Admin - Service Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'categoryId',
          in: 'query',
          schema: { type: 'string' },
          description: 'Filter by category ID (optional)',
        },
      ],
      responses: {
        '200': { description: 'List of services' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    post: {
      summary: 'Create a new service',
      tags: ['Admin - Service Management'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'price', 'categoryId'],
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
                price: { type: 'number', description: 'Service price' },
                categoryId: { type: 'string', description: 'Category ID' },
                duration: { type: 'number', description: 'Duration in minutes' },
                image: { type: 'string', description: 'Image URL' },
                isActive: { type: 'boolean', default: true },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Service created successfully' },
        '400': { description: 'Invalid input' },
        '404': { description: 'Category not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
  },
  '/api/admin/services/{id}': {
    get: {
      summary: 'Get service by ID (Admin)',
      tags: ['Admin - Service Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': { description: 'Service details' },
        '404': { description: 'Service not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    put: {
      summary: 'Update service',
      tags: ['Admin - Service Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
                price: { type: 'number' },
                categoryId: { type: 'string' },
                duration: { type: 'number' },
                image: { type: 'string' },
                isActive: { type: 'boolean' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Service updated successfully' },
        '404': { description: 'Service or category not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    delete: {
      summary: 'Delete service',
      tags: ['Admin - Service Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
        },
      ],
      responses: {
        '200': { description: 'Service deleted successfully' },
        '404': { description: 'Service not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
  },
};
