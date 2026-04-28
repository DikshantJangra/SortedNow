export const engineerPaths = {
  '/api/admin/engineers': {
    get: {
      summary: 'Get all engineers',
      tags: ['Admin - Engineer Management'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', default: 1 },
          description: 'Page number',
        },
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', default: 10 },
          description: 'Items per page',
        },
        {
          name: 'includeInactive',
          in: 'query',
          schema: { type: 'boolean', default: false },
          description: 'Include inactive engineers',
        },
      ],
      responses: {
        '200': {
          description: 'List of engineers with pagination',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  engineers: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        name: { type: 'string' },
                        email: { type: 'string' },
                        phone: { type: 'string' },
                        assignedServices: {
                          type: 'array',
                          items: { type: 'string' },
                          description: 'Array of service IDs',
                        },
                        image: { type: 'string' },
                        isActive: { type: 'boolean' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                      },
                    },
                  },
                  pagination: {
                    type: 'object',
                    properties: {
                      page: { type: 'integer' },
                      limit: { type: 'integer' },
                      total: { type: 'integer' },
                      totalPages: { type: 'integer' },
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
      summary: 'Create a new engineer',
      tags: ['Admin - Engineer Management'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name', 'email', 'phone'],
              properties: {
                name: { type: 'string' },
                email: { type: 'string', format: 'email' },
                phone: { type: 'string' },
                assignedServices: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Array of service IDs',
                },
                image: { type: 'string', description: 'Profile image URL' },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'Engineer created successfully' },
        '400': { description: 'Invalid input' },
        '404': { description: 'One or more assigned services not found' },
        '409': { description: 'Engineer with this email already exists' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
  },
  '/api/admin/engineers/{id}': {
    get: {
      summary: 'Get engineer by ID',
      tags: ['Admin - Engineer Management'],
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
        '200': { description: 'Engineer details' },
        '404': { description: 'Engineer not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    put: {
      summary: 'Update engineer',
      tags: ['Admin - Engineer Management'],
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
                email: { type: 'string', format: 'email' },
                phone: { type: 'string' },
                assignedServices: {
                  type: 'array',
                  items: { type: 'string' },
                },
                image: { type: 'string' },
                isActive: { type: 'boolean' },
              },
            },
          },
        },
      },
      responses: {
        '200': { description: 'Engineer updated successfully' },
        '404': { description: 'Engineer or service not found' },
        '409': { description: 'Engineer with this email already exists' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
    delete: {
      summary: 'Soft delete engineer',
      tags: ['Admin - Engineer Management'],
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
        '200': { description: 'Engineer deleted successfully (soft delete)' },
        '404': { description: 'Engineer not found' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - Admin access required' },
      },
    },
  },
};
