export const categoryPaths = {
  '/api/admin/categories': {
    get: {
      summary: 'Get all categories',
      tags: ['Admin - Category Management'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'List of categories',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  categories: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        name: { type: 'string' },
                        description: { type: 'string' },
                        icon: { type: 'string' },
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
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    post: {
      summary: 'Create a new category',
      tags: ['Admin - Category Management'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name'],
              properties: {
                name: { type: 'string', description: 'Category name' },
                description: { type: 'string', description: 'Category description' },
                icon: { type: 'string', description: 'Icon URL or identifier' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Category created successfully' },
        '400': { description: 'Invalid input or category already exists' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
  },
  '/api/admin/categories/{id}': {
    get: {
      summary: 'Get category by ID',
      tags: ['Admin - Category Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Category ID',
        },
      ],
      responses: {
        '200': {
          description: 'Category details',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  category: { type: 'object' },
                },
              },
            },
          },
        },
        '404': { description: 'Category not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    put: {
      summary: 'Update category',
      tags: ['Admin - Category Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Category ID',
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
                icon: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Category updated successfully' },
        '400': { description: 'Invalid input or name conflict' },
        '404': { description: 'Category not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    delete: {
      summary: 'Delete category',
      tags: ['Admin - Category Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Category ID',
        },
      ],
      responses: {
        '200': { description: 'Category deleted successfully' },
        '404': { description: 'Category not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
  },
};
