export const quotationPaths = {
  '/api/quotations': {
    post: {
      summary: 'Create quotation',
      description: 'Engineer creates a quotation for a confirmed booking after visiting the customer location. Fixed call-out fee of ₦10,000 + labor fee + materials (with breakdown).',
      tags: ['Engineer - Quotation'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['bookingId', 'laborFee'],
              properties: {
                bookingId: { type: 'string', description: 'Booking ID' },
                laborFee: { type: 'number', example: 40000, description: 'Cost of labor/workmanship' },
                materials: {
                  type: 'array',
                  description: 'Array of materials with name, price, and quantity',
                  items: {
                    type: 'object',
                    required: ['name', 'price', 'quantity'],
                    properties: {
                      name: { type: 'string', example: 'Copper Pipe', description: 'Material name' },
                      price: { type: 'number', example: 5000, description: 'Price per unit in Naira' },
                      quantity: { type: 'number', example: 5, description: 'Number of units' },
                    },
                  },
                },
              },
            },
            example: {
              bookingId: 'booking_123',
              laborFee: 40000,
              materials: [
                { name: 'Copper Pipe', price: 5000, quantity: 5 },
                { name: 'PVC Fittings', price: 2000, quantity: 10 },
                { name: 'Sealant', price: 1500, quantity: 2 }
              ]
            }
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
                          laborFee: { type: 'number', example: 40000, description: 'Labor/workmanship cost' },
                          materialCost: { type: 'number', example: 53000, description: 'Total cost of all materials' },
                          totalCost: { type: 'number', example: 103000, description: 'Call-out + labor + materials' },
                          platformFee: { type: 'number', example: 18600, description: '20% of (labor + materials)' },
                          engineerPayout: { type: 'number', example: 42000, description: 'Call-out + 80% labor' },
                          materialVendorPayout: { type: 'number', example: 42400, description: '80% of materials' },
                          materials: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                name: { type: 'string', example: 'Copper Pipe' },
                                price: { type: 'number', example: 5000 },
                                quantity: { type: 'number', example: 5 },
                                total: { type: 'number', example: 25000, description: 'price × quantity' },
                              },
                            },
                          },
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
                          laborFee: { type: 'number', example: 40000 },
                          materialCost: { type: 'number', example: 53000 },
                          totalCost: { type: 'number', example: 103000 },
                          platformFee: { type: 'number', example: 18600 },
                          engineerPayout: { type: 'number', example: 42000 },
                          materialVendorPayout: { type: 'number', example: 42400 },
                          materials: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                name: { type: 'string' },
                                price: { type: 'number' },
                                quantity: { type: 'number' },
                                total: { type: 'number' },
                              },
                            },
                          },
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
      summary: 'Approve quotation (Customer only)',
      description: 'Customer approves the quotation after verifying wallet balance. System checks if customer has sufficient funds before approval. Booking status changes to "payment_pending".',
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
                          totalCost: { type: 'number', example: 103000 },
                          customerApprovedAt: { type: 'string', format: 'date-time' },
                        },
                      },
                      walletBalance: { type: 'number', example: 150000, description: 'Customer current wallet balance' },
                      message: { type: 'string', example: 'Quotation approved. Please proceed to payment.' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Bad request - insufficient balance or only pending quotations can be approved',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Insufficient wallet balance. Required: ₦103,000, Available: ₦50,000' },
                },
              },
            },
          },
        },
        '401': { description: 'Unauthorized' },
        '403': { description: 'Forbidden - only customer can approve' },
        '404': { description: 'Quotation or wallet not found' },
      },
    },
  },
  '/api/quotations/{id}/reject': {
    put: {
      summary: 'Reject quotation (Customer only)',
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
      summary: 'Revise quotation (Engineer only)',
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
              required: ['laborFee'],
              properties: {
                laborFee: { type: 'number', example: 35000, description: 'Revised labor cost' },
                materials: {
                  type: 'array',
                  description: 'Revised materials array',
                  items: {
                    type: 'object',
                    required: ['name', 'price', 'quantity'],
                    properties: {
                      name: { type: 'string', example: 'Copper Pipe' },
                      price: { type: 'number', example: 4500 },
                      quantity: { type: 'number', example: 4 },
                    },
                  },
                },
              },
            },
            example: {
              laborFee: 35000,
              materials: [
                { name: 'Copper Pipe', price: 4500, quantity: 4 },
                { name: 'PVC Fittings', price: 1800, quantity: 8 }
              ]
            }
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
                          totalCost: { type: 'number', example: 63400 },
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
