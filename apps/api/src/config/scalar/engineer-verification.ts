export const engineerVerificationPaths = {
  '/api/engineer/complete-profile': {
    post: {
      summary: 'Complete engineer profile (Engineer)',
      description: 'Submit professional profile, location, and payment details for verification. Creates or updates engineer profile.',
      tags: ['Engineer Verification'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: [
                'primarySpecialty',
                'category',
                'yearsOfExperience',
                'idType',
                'idNumber',
                'idDocument',
                'location',
                'bankDetails',
              ],
              properties: {
                primarySpecialty: {
                  type: 'string',
                  example: 'Electrical Installation',
                  description: 'Primary area of expertise',
                },
                category: {
                  type: 'string',
                  example: 'Electrician',
                  description: 'Professional category',
                },
                yearsOfExperience: {
                  type: 'string',
                  enum: ['1-3', '4-7', '8-12', '13+'],
                  example: '4-7',
                  description: 'Years of professional experience',
                },
                idType: {
                  type: 'string',
                  enum: ['NIN', 'BVN', 'Passport', 'Driver License'],
                  example: 'NIN',
                  description: 'Type of identification document',
                },
                idNumber: {
                  type: 'string',
                  example: '12345678901',
                  description: 'Identification number',
                },
                idDocument: {
                  type: 'string',
                  example: '/uploads/engineer123_id_document.pdf',
                  description: 'URL to uploaded ID document (upload via /api/upload first)',
                },
                location: {
                  type: 'object',
                  required: ['state', 'city', 'streetAddress', 'nearestLandmark'],
                  properties: {
                    state: { type: 'string', example: 'Lagos' },
                    city: { type: 'string', example: 'Ikeja' },
                    streetAddress: { type: 'string', example: '15 Mobolaji Bank, Anthony Way' },
                    nearestLandmark: { type: 'string', example: 'Near Ikeja Mall' },
                    latitude: { type: 'number', example: 6.5833, description: 'GPS latitude (optional)' },
                    longitude: { type: 'number', example: 3.35, description: 'GPS longitude (optional)' },
                  },
                },
                bankDetails: {
                  type: 'object',
                  required: ['accountName', 'bankName', 'accountNumber'],
                  properties: {
                    accountName: { type: 'string', example: 'John Doe' },
                    bankName: { type: 'string', example: 'GTBank PLC' },
                    accountNumber: { type: 'string', example: '0123456789' },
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
                  message: { type: 'string', example: 'Profile submitted successfully. Awaiting admin verification.' },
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
                          phone: { type: 'string' },
                          primarySpecialty: { type: 'string' },
                          category: { type: 'string' },
                          yearsOfExperience: { type: 'string' },
                          idType: { type: 'string' },
                          idNumber: { type: 'string' },
                          idDocument: { type: 'string' },
                          location: { type: 'object' },
                          bankDetails: { type: 'object' },
                          verificationStatus: { type: 'string', example: 'pending' },
                          isVerified: { type: 'boolean', example: false },
                          isActive: { type: 'boolean', example: false },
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
        '200': {
          description: 'Profile updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Profile updated successfully. Awaiting admin verification.' },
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
          description: 'Invalid input',
        },
        '401': {
          description: 'Unauthorized',
        },
      },
    },
  },
  '/api/engineer/profile': {
    get: {
      summary: 'Get engineer profile (Engineer)',
      description: 'Get authenticated engineer profile details including verification status.',
      tags: ['Engineer Verification'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Engineer profile retrieved',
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
                          phone: { type: 'string' },
                          primarySpecialty: { type: 'string' },
                          category: { type: 'string' },
                          yearsOfExperience: { type: 'string' },
                          idType: { type: 'string' },
                          idNumber: { type: 'string' },
                          idDocument: { type: 'string' },
                          location: { type: 'object' },
                          bankDetails: { type: 'object' },
                          assignedServices: { type: 'array', items: { type: 'string' } },
                          verificationStatus: { type: 'string', enum: ['pending', 'approved', 'rejected'] },
                          isVerified: { type: 'boolean' },
                          isActive: { type: 'boolean' },
                          isOnline: { type: 'boolean' },
                          rating: { type: 'number' },
                          completedJobs: { type: 'number' },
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
        '404': {
          description: 'Engineer profile not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Engineer profile not found. Please complete your profile.' },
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
  '/api/engineer/bookings': {
    get: {
      summary: 'Get engineer bookings with filters (Engineer)',
      description: 'Get list of bookings assigned to engineer with filters: requests (awaiting response), active (in progress), upcoming (future confirmed), completed, cancelled.',
      tags: ['Engineer Verification'],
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
          name: 'filter',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['requests', 'active', 'upcoming', 'completed', 'cancelled'],
          },
          description: 'Filter bookings: requests (awaiting_engineer), active (confirmed/in-progress), upcoming (future confirmed), completed, cancelled',
        },
      ],
      responses: {
        '200': {
          description: 'Engineer bookings retrieved',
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
                        customerId: { type: 'string' },
                        serviceId: { type: 'string' },
                        service: { type: 'object' },
                        engineerId: { type: 'string' },
                        scheduledDate: { type: 'string' },
                        scheduledTime: { type: 'string' },
                        priority: { type: 'string' },
                        issueDetails: { type: 'string' },
                        photos: { type: 'array', items: { type: 'string' } },
                        location: { type: 'object' },
                        customerDetails: { type: 'object' },
                        status: { type: 'string' },
                        totalPrice: { type: 'number' },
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
        '400': {
          description: 'Invalid filter',
        },
        '403': {
          description: 'Only engineers can view bookings',
        },
        '401': {
          description: 'Unauthorized',
        },
      },
    },
  },
  '/api/engineer/bookings/{id}': {
    get: {
      summary: 'Get booking details (Engineer)',
      description: 'Get detailed booking information including customer details, location, service, quotation, review, ETA, and progress timeline.',
      tags: ['Engineer Verification'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Booking ID',
        },
      ],
      responses: {
        '200': {
          description: 'Booking details retrieved',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      booking: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          customerId: { type: 'string' },
                          serviceId: { type: 'string' },
                          service: { type: 'object', description: 'Service details' },
                          engineerId: { type: 'string' },
                          engineer: {
                            type: 'object',
                            properties: {
                              id: { type: 'string' },
                              name: { type: 'string' },
                              image: { type: 'string' },
                              rating: { type: 'number' },
                              completedJobs: { type: 'number' },
                              isVerified: { type: 'boolean' },
                            },
                          },
                          scheduledDate: { type: 'string' },
                          scheduledTime: { type: 'string' },
                          priority: { type: 'string' },
                          issueDetails: { type: 'string' },
                          photos: { type: 'array', items: { type: 'string' } },
                          location: {
                            type: 'object',
                            properties: {
                              state: { type: 'string' },
                              city: { type: 'string' },
                              streetAddress: { type: 'string' },
                              nearestLandmark: { type: 'string' },
                              latitude: { type: 'number' },
                              longitude: { type: 'number' },
                            },
                          },
                          customerDetails: {
                            type: 'object',
                            properties: {
                              name: { type: 'string' },
                              email: { type: 'string' },
                              phone: { type: 'string' },
                            },
                          },
                          status: { type: 'string' },
                          totalPrice: { type: 'number' },
                          quotation: { type: 'object', nullable: true, description: 'Quotation if exists' },
                          review: { type: 'object', nullable: true, description: 'Review if exists' },
                          eta: { type: 'string', nullable: true, example: '20 - 30 mins' },
                          timeline: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                step: { type: 'string', example: 'Pro Matched' },
                                status: { type: 'string', enum: ['completed', 'pending'] },
                                timestamp: { type: 'string', format: 'date-time', nullable: true },
                              },
                            },
                          },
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
        '404': {
          description: 'Booking not found or not assigned to you',
        },
        '403': {
          description: 'Only engineers can view booking details',
        },
        '401': {
          description: 'Unauthorized',
        },
      },
    },
  },
  '/api/admin/engineer-verifications/pending': {
    get: {
      summary: 'Get pending engineer verifications (Admin)',
      description: 'Get list of engineers awaiting verification with pagination.',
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
          schema: { type: 'integer', default: 10 },
          description: 'Items per page',
        },
      ],
      responses: {
        '200': {
          description: 'Pending verifications retrieved',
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
                        idType: { type: 'string' },
                        idNumber: { type: 'string' },
                        idDocument: { type: 'string' },
                        location: { type: 'object' },
                        bankDetails: { type: 'object' },
                        verificationStatus: { type: 'string', example: 'pending' },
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
  '/api/admin/engineer-verifications/{id}/verify': {
    put: {
      summary: 'Verify engineer (Admin)',
      description: 'Approve or reject engineer verification, assign services, and activate account.',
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
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                isVerified: {
                  type: 'boolean',
                  example: true,
                  description: 'Verify and activate engineer account',
                },
                verificationStatus: {
                  type: 'string',
                  enum: ['pending', 'approved', 'rejected'],
                  example: 'approved',
                  description: 'Verification status',
                },
                assignedServices: {
                  type: 'array',
                  items: { type: 'string' },
                  example: ['service-123', 'service-456'],
                  description: 'Array of service IDs to assign to engineer',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Engineer verification updated',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Engineer verification updated successfully' },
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
          description: 'Invalid input',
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
};
