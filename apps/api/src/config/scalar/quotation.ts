export const quotationPaths = {
  '/api/quotations': {
    post: {
      summary: 'Create quotation',
      description: 'Engineer creates a quotation for a confirmed booking after visiting the customer location. Fixed call-out fee of ₦10,000 + workmanship + materials.',
      tags: ['Engineer - Quotation'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['bookingId', 'workmanshipCost', 'materialCost'],
              properties: {
                bookingId: { type: 'string', description: 'Booking ID' },
                workmanshipCost: { type: 'number', example: 40000, description: 'Cost of labor/workmanship' },
                materialCost: { type: 'number', example: 20000, description: 'Cost of materials' },
                breakdown: {
                  type: 'array',
                  description: 'Optional detailed breakdown of costs',
                  items: {
                    type: 'object',
                    properties: {
                      item: { type: 'string', example: 'PVC Pipes' },
                      cost: { type: 'number', example: 5000 },
                      type: { type: 'string', enum: ['material', 'workmanship'] },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Quotation created successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Quotation created successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      quotation: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          bookingId: { type: 'string' },
                          engineerId: { type: 'string' },
                          customerId: { type: 'string' },
                          callOutFee: { type: 'number', example: 10000, description: 'Fixed call-out fee' },
                          workmanshipCost: { type: 'number', example: 40000 },
                          materialCost: { type: 'number', example: 20000 },
                          totalCost: { type: 'number', example: 70000, description: 'Call-out + workmanship + material' },
                          platformFee: { type: 'number', example: 12000, description: '20% of (workmanship + material)' },
                          engineerPayout: { type: 'number', example: 42000, description: 'Call-out + 80% workmanship' },
                          materialVendorPayout: { type: 'number', example: 16000, description: '80% of material' },
                          breakdown: { type: 'array' },
                          status: { type: 'string', enum: ['pending', 'approved', 'rejected'] },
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
        '400': { description: 'Bad request - validation error' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - only workers can create quotations' },
        '404': { description: 'Booking not found' },
        '409': { description: 'Active quotation already exists' },
      },
    },
  },
  '/api/quotations/booking/{bookingId}': {
    get: {
      summary: 'Get quotation by booking ID',
      description: 'Get quotation details for a specific booking. Accessible by customer or assigned engineer.',
      tags: ['Engineer - Quotation'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'bookingId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Booking ID',
        },
      ],
      responses: {
        '200': {
          description: 'Quotation retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      quotation: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          bookingId: { type: 'string' },
                          engineerId: { type: 'string' },
                          customerId: { type: 'string' },
                          callOutFee: { type: 'number', example: 10000 },
                          workmanshipCost: { type: 'number', example: 40000 },
                          materialCost: { type: 'number', example: 20000 },
                          totalCost: { type: 'number', example: 70000 },
                          platformFee: { type: 'number', example: 12000 },
                          engineerPayout: { type: 'number', example: 42000 },
                          materialVendorPayout: { type: 'number', example: 16000 },
                          breakdown: { type: 'array' },
                          status: { type: 'string' },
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
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - no access to this quotation' },
        '404': { description: 'Quotation or booking not found' },
      },
    },
  },
  '/api/quotations/{id}/approve': {
    put: {
      summary: 'Approve quotation',
      description: 'Customer approves the quotation. Booking status changes to "payment_pending".',
      tags: ['Engineer - Quotation'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Quotation ID',
        },
      ],
      responses: {
        '200': {
          description: 'Quotation approved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Quotation approved successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      quotation: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          status: { type: 'string', example: 'approved' },
                          customerApprovedAt: { type: 'string', format: 'date-time' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': { description: 'Bad request - only pending quotations can be approved' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - only customer can approve' },
        '404': { description: 'Quotation not found' },
      },
    },
  },
  '/api/quotations/{id}/reject': {
    put: {
      summary: 'Reject quotation',
      description: 'Customer rejects the quotation. Engineer can revise and resubmit.',
      tags: ['Engineer - Quotation'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Quotation ID',
        },
      ],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                reason: { type: 'string', example: 'Price too high', description: 'Optional rejection reason' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Quotation rejected successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Quotation rejected successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      quotation: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          status: { type: 'string', example: 'rejected' },
                          rejectionReason: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': { description: 'Bad request - only pending quotations can be rejected' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - only customer can reject' },
        '404': { description: 'Quotation not found' },
      },
    },
  },
  '/api/quotations/{id}/revise': {
    put: {
      summary: 'Revise quotation',
      description: 'Engineer revises a rejected quotation with new costs. Status changes back to "pending".',
      tags: ['Engineer - Quotation'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Quotation ID',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['workmanshipCost', 'materialCost'],
              properties: {
                workmanshipCost: { type: 'number', example: 35000 },
                materialCost: { type: 'number', example: 18000 },
                breakdown: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      item: { type: 'string' },
                      cost: { type: 'number' },
                      type: { type: 'string', enum: ['material', 'workmanship'] },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Quotation revised successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Quotation revised successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      quotation: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          status: { type: 'string', example: 'pending' },
                          totalCost: { type: 'number', example: 63000 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': { description: 'Bad request - only rejected quotations can be revised' },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - only engineer can revise' },
        '404': { description: 'Quotation not found' },
      },
    },
  },
};
