export const complaintPaths = {
  '/api/complaints': {
    post: {
      summary: 'Create complaint (Customer)',
      description: 'Submit a complaint about a booking or general issue. Admin will respond via email.',
      tags: ['Complaints'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['subject', 'description'],
              properties: {
                bookingId: { type: 'string', description: 'Optional booking ID if complaint is related to a specific booking' },
                subject: { type: 'string', example: 'Poor service quality', description: 'Complaint subject' },
                description: { type: 'string', example: 'The engineer arrived late and did not complete the work properly.', description: 'Detailed description of the complaint' },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Complaint submitted successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Complaint submitted successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      complaint: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          bookingId: { type: 'string', nullable: true },
                          subject: { type: 'string' },
                          description: { type: 'string' },
                          status: { type: 'string', enum: ['pending', 'in-progress', 'resolved', 'closed'], example: 'pending' },
                          response: { type: 'string', nullable: true },
                          respondedBy: { type: 'string', nullable: true },
                          respondedAt: { type: 'string', format: 'date-time', nullable: true },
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
        '400': {
          description: 'Invalid input or booking not found',
        },
        '401': {
          description: 'Unauthorized',
        },
      },
    },
    get: {
      summary: 'Get user complaints (Customer)',
      description: 'Get all complaints submitted by the authenticated user with pagination and status filtering.',
      tags: ['Complaints'],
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
          name: 'status',
          in: 'query',
          schema: { type: 'string', enum: ['pending', 'in-progress', 'resolved', 'closed'] },
          description: 'Filter by status',
        },
      ],
      responses: {
        '200': {
          description: 'User complaints with pagination',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        userId: { type: 'string' },
                        bookingId: { type: 'string', nullable: true },
                        subject: { type: 'string' },
                        description: { type: 'string' },
                        status: { type: 'string' },
                        response: { type: 'string', nullable: true },
                        respondedBy: { type: 'string', nullable: true },
                        respondedAt: { type: 'string', format: 'date-time', nullable: true },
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
        '401': {
          description: 'Unauthorized',
        },
      },
    },
  },
  '/api/complaints/{id}': {
    get: {
      summary: 'Get complaint by ID',
      description: 'Get details of a specific complaint. Accessible by complaint owner or admin.',
      tags: ['Complaints'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Complaint ID',
        },
      ],
      responses: {
        '200': {
          description: 'Complaint details',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      complaint: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          user: {
                            type: 'object',
                            properties: {
                              id: { type: 'string' },
                              name: { type: 'string' },
                              email: { type: 'string' },
                              phone: { type: 'string' },
                            },
                          },
                          bookingId: { type: 'string', nullable: true },
                          subject: { type: 'string' },
                          description: { type: 'string' },
                          status: { type: 'string' },
                          response: { type: 'string', nullable: true },
                          respondedBy: { type: 'string', nullable: true },
                          respondedAt: { type: 'string', format: 'date-time', nullable: true },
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
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'You do not have access to this complaint',
        },
        '404': {
          description: 'Complaint not found',
        },
      },
    },
  },
  '/api/admin/complaints': {
    get: {
      summary: 'Get all complaints (Admin only)',
      description: 'Get all complaints with pagination and status filtering. Includes user details.',
      tags: ['Admin - Complaints'],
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
          schema: { type: 'integer', default: 20 },
          description: 'Items per page',
        },
        {
          name: 'status',
          in: 'query',
          schema: { type: 'string', enum: ['pending', 'in-progress', 'resolved', 'closed'] },
          description: 'Filter by status',
        },
      ],
      responses: {
        '200': {
          description: 'All complaints with pagination',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        userId: { type: 'string' },
                        user: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            email: { type: 'string' },
                            phone: { type: 'string' },
                          },
                        },
                        bookingId: { type: 'string', nullable: true },
                        subject: { type: 'string' },
                        description: { type: 'string' },
                        status: { type: 'string' },
                        response: { type: 'string', nullable: true },
                        respondedBy: { type: 'string', nullable: true },
                        respondedAt: { type: 'string', format: 'date-time', nullable: true },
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
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Admin access required',
        },
      },
    },
  },
  '/api/admin/complaints/{id}/respond': {
    put: {
      summary: 'Respond to complaint (Admin only)',
      description: 'Admin responds to a complaint and sends email notification to the customer.',
      tags: ['Admin - Complaints'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Complaint ID',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['response'],
              properties: {
                response: { type: 'string', example: 'We apologize for the inconvenience. We have investigated the issue and taken appropriate action.', description: 'Admin response to the complaint' },
                status: { type: 'string', enum: ['pending', 'in-progress', 'resolved', 'closed'], default: 'resolved', description: 'Updated status (defaults to resolved)' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Response sent successfully and customer notified via email',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Response sent successfully and customer notified via email' },
                  data: {
                    type: 'object',
                    properties: {
                      complaint: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          bookingId: { type: 'string', nullable: true },
                          subject: { type: 'string' },
                          description: { type: 'string' },
                          status: { type: 'string', example: 'resolved' },
                          response: { type: 'string' },
                          respondedBy: { type: 'string' },
                          respondedAt: { type: 'string', format: 'date-time' },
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
        '400': {
          description: 'Invalid input',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Admin access required',
        },
        '404': {
          description: 'Complaint not found',
        },
      },
    },
  },
};
