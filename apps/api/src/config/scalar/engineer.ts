export const engineerPaths = {
  // Engineer Profile Management
  '/api/engineer/complete-profile': {
    post: {
      summary: 'Complete engineer profile',
      tags: ['Engineer - Profile'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['primarySpecialty', 'category', 'yearsOfExperience', 'idType', 'idNumber', 'idDocument', 'location', 'bankDetails'],
              properties: {
                primarySpecialty: { type: 'string', example: 'Electrical Installation' },
                category: { type: 'string', example: 'Electrician' },
                yearsOfExperience: { type: 'string', enum: ['1-3', '4-7', '8-12', '13+'], example: '4-7' },
                idType: { type: 'string', enum: ['BVN', 'NIN', 'Passport'], example: 'BVN', description: 'Production: BVN only. Test: BVN, NIN, Passport' },
                idNumber: { type: 'string', example: '22222222222' },
                idDocument: { type: 'string', description: 'URL to uploaded ID document' },
                location: {
                  type: 'object',
                  required: ['state', 'city', 'streetAddress', 'nearestLandmark'],
                  properties: {
                    state: { type: 'string', example: 'Lagos' },
                    city: { type: 'string', example: 'Ikeja' },
                    streetAddress: { type: 'string', example: '123 Main Street' },
                    nearestLandmark: { type: 'string', example: 'Near City Mall' },
                    latitude: { type: 'number', example: 6.5244 },
                    longitude: { type: 'number', example: 3.3792 },
                  },
                },
                bankDetails: {
                  type: 'object',
                  required: ['accountName', 'bankName', 'accountNumber'],
                  properties: {
                    accountName: { type: 'string', example: 'John Doe' },
                    bankName: { type: 'string', example: 'Access Bank' },
                    accountNumber: { type: 'string', example: '0123456789' },
                  },
                },
                guarantor: {
                  type: 'object',
                  properties: {
                    name: { type: 'string', example: 'Jane Smith' },
                    phone: { type: 'string', example: '+2348012345678' },
                    email: { type: 'string', example: 'guarantor@example.com' },
                    relationship: { type: 'string', example: 'Friend' },
                    placeOfWork: { type: 'string', example: 'ABC Company' },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Profile created successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Profile submitted and ID verified successfully. Awaiting admin approval.' },
                  data: {
                    type: 'object',
                    properties: {
                      engineer: { type: 'object' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Bad request - Validation error',
        },
        '401': {
          description: 'Unauthorized',
        },
      },
    },
  },
  '/api/engineer/location': {
    put: {
      summary: 'Update engineer location',
      tags: ['Engineer - Profile'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['latitude', 'longitude'],
              properties: {
                latitude: { type: 'number', example: 6.5244 },
                longitude: { type: 'number', example: 3.3792 },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Location updated successfully',
        },
        '400': {
          description: 'Invalid coordinates',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Only engineers can update location',
        },
      },
    },
  },
  '/api/engineer/bookings': {
    get: {
      summary: 'Get engineer bookings',
      tags: ['Engineer - Bookings'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', default: 1 },
        },
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', default: 10 },
        },
        {
          name: 'filter',
          in: 'query',
          schema: { type: 'string', enum: ['requests', 'active', 'upcoming', 'completed', 'cancelled'] },
        },
      ],
      responses: {
        '200': {
          description: 'List of bookings',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Only engineers can view bookings',
        },
      },
    },
  },
  '/api/engineer/bookings/{id}': {
    get: {
      summary: 'Get booking details',
      tags: ['Engineer - Bookings'],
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
        '200': {
          description: 'Booking details',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Only engineers can view booking details',
        },
        '404': {
          description: 'Booking not found',
        },
      },
    },
  },
  '/api/engineer/dashboard': {
    get: {
      summary: 'Get engineer dashboard',
      tags: ['Engineer - Dashboard'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Engineer dashboard data',
        },
        '401': {
          description: 'Unauthorized',
        },
      },
    },
  },
  // Guarantor Verification
  '/api/guarantor/verify/{token}': {
    get: {
      summary: 'Verify guarantor (Public)',
      tags: ['Engineer - Guarantor'],
      parameters: [
        {
          name: 'token',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Verification token from email',
        },
      ],
      responses: {
        '200': {
          description: 'Guarantor verified successfully',
        },
        '400': {
          description: 'Invalid or expired token',
        },
        '404': {
          description: 'Token not found',
        },
      },
    },
  },
  '/api/engineer/guarantor': {
    put: {
      summary: 'Update guarantor information',
      tags: ['Engineer - Guarantor'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['guarantorName', 'guarantorEmail'],
              properties: {
                guarantorName: { type: 'string', example: 'Jane Smith' },
                guarantorEmail: { type: 'string', example: 'guarantor@example.com' },
                guarantorPhone: { type: 'string', example: '+2348012345678' },
                relationship: { type: 'string', example: 'Friend' },
                placeOfWork: { type: 'string', example: 'ABC Company' },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Guarantor information updated and verification email sent',
        },
        '400': {
          description: 'Invalid input or cannot update after approval',
        },
        '401': {
          description: 'Unauthorized',
        },
        '404': {
          description: 'Engineer profile not found',
        },
      },
    },
  },
  '/api/engineer/guarantor/resend': {
    post: {
      summary: 'Resend guarantor verification email',
      tags: ['Engineer - Guarantor'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Verification email sent to guarantor',
        },
        '400': {
          description: 'No guarantor information or already verified',
        },
        '401': {
          description: 'Unauthorized',
        },
        '404': {
          description: 'Engineer profile not found',
        },
      },
    },
  },
  // Admin - Engineer Verification
  '/api/admin/engineers/pending': {
    get: {
      summary: 'Get pending engineer verifications (Admin)',
      tags: ['Admin - Engineer Verification'],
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
      ],
      responses: {
        '200': {
          description: 'List of pending engineer verifications with guarantor information',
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
                        name: { type: 'string' },
                        email: { type: 'string' },
                        phone: { type: 'string' },
                        primarySpecialty: { type: 'string' },
                        category: { type: 'string' },
                        yearsOfExperience: { type: 'string' },
                        idType: { type: 'string', example: 'BVN' },
                        idDocument: { type: 'string' },
                        verificationStatus: { type: 'string', example: 'pending' },
                        location: {
                          type: 'object',
                          properties: {
                            state: { type: 'string' },
                            city: { type: 'string' },
                            streetAddress: { type: 'string' },
                            nearestLandmark: { type: 'string' },
                          },
                        },
                        bankDetails: {
                          type: 'object',
                          properties: {
                            accountName: { type: 'string' },
                            bankName: { type: 'string' },
                            accountNumber: { type: 'string' },
                            verified: { type: 'boolean' },
                          },
                        },
                        guarantor: {
                          type: 'object',
                          properties: {
                            name: { type: 'string', example: 'John Doe' },
                            phone: { type: 'string', example: '+2348012345678' },
                            email: { type: 'string', example: 'guarantor@example.com' },
                            relationship: { type: 'string', example: 'Friend' },
                            placeOfWork: { type: 'string', example: 'ABC Company' },
                          },
                        },
                        user: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            email: { type: 'string' },
                            phone: { type: 'string' },
                          },
                        },
                        createdAt: { type: 'string', format: 'date-time' },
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
          description: 'Forbidden - Admin access required',
        },
      },
    },
  },
  '/api/admin/engineers/{engineerId}/approve': {
    put: {
      summary: 'Approve engineer verification (Admin)',
      tags: ['Admin - Engineer Verification'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'engineerId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Engineer ID',
        },
      ],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                note: {
                  type: 'string',
                  description: 'Optional approval note',
                  example: 'Your registration has been approved. Welcome aboard!'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Engineer approved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Engineer approved successfully' },
                      engineerId: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Bad request - Engineer already processed',
        },
        '404': {
          description: 'Engineer not found',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Forbidden - Admin access required',
        },
      },
    },
  },
  '/api/admin/engineers/{engineerId}/reject': {
    put: {
      summary: 'Reject engineer verification (Admin)',
      tags: ['Admin - Engineer Verification'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'engineerId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Engineer ID',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['note'],
              properties: {
                note: {
                  type: 'string',
                  description: 'Required rejection note explaining why the registration was rejected',
                  example: 'Incomplete documentation. Please resubmit with valid ID proof.'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Engineer rejected successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Engineer registration rejected' },
                      engineerId: { type: 'string' },
                      note: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Bad request - Missing note or engineer already processed',
        },
        '404': {
          description: 'Engineer not found',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Forbidden - Admin access required',
        },
      },
    },
  },
  '/api/admin/engineers/{id}': {
    get: {
      summary: 'Get engineer details (Admin)',
      tags: ['Admin - Engineer Verification'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Engineer ID',
        },
      ],
      responses: {
        '200': {
          description: 'Enriched engineer profile with stats',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      engineer: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          name: { type: 'string' },
                          email: { type: 'string' },
                          phone: { type: 'string', nullable: true },
                          image: { type: 'string', nullable: true },
                          primarySpecialty: { type: 'string', nullable: true },
                          category: { type: 'string', nullable: true },
                          yearsOfExperience: { type: 'string', nullable: true },
                          idType: { type: 'string', nullable: true },
                          verificationStatus: { type: 'string', example: 'approved' },
                          isVerified: { type: 'boolean' },
                          isActive: { type: 'boolean' },
                          adminNote: { type: 'string', nullable: true },
                          location: { type: 'object', nullable: true },
                          bankDetails: { type: 'object', nullable: true },
                          guarantor: { type: 'object', nullable: true },
                          guarantorVerification: { type: 'object', nullable: true },
                          rating: { type: 'number', example: 4.5 },
                          completedJobs: { type: 'integer', example: 12 },
                          totalBookings: { type: 'integer', example: 15 },
                          successRate: { type: 'integer', example: 80, description: 'Percentage' },
                          totalEarnings: { type: 'number', example: 45000 },
                          joinedDate: { type: 'string', format: 'date-time' },
                          createdAt: { type: 'string', format: 'date-time' },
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
        '403': { description: 'Forbidden - Admin access required' },
        '404': { description: 'Engineer not found' },
      },
    },
  },
};
