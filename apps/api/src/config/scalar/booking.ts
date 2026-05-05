export const bookingPaths = {
  '/api/bookings/available-engineers': {
    get: {
      summary: 'Get available engineers for booking',
      description: 'Get list of online engineers who can handle the requested service, sorted by distance from user location.',
      tags: ['Bookings'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'serviceId',
          in: 'query',
          required: true,
          schema: { type: 'string' },
          description: 'Service ID to filter engineers',
        },
        {
          name: 'latitude',
          in: 'query',
          required: true,
          schema: { type: 'number' },
          description: 'User GPS latitude',
        },
        {
          name: 'longitude',
          in: 'query',
          required: true,
          schema: { type: 'number' },
          description: 'User GPS longitude',
        },
      ],
      responses: {
        '200': {
          description: 'List of available engineers',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      engineers: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            image: { type: 'string' },
                            rating: { type: 'number', example: 4.5 },
                            completedJobs: { type: 'number', example: 25 },
                            distance: { type: 'number', example: 2.4, description: 'Distance in km' },
                            location: {
                              type: 'object',
                              properties: {
                                latitude: { type: 'number' },
                                longitude: { type: 'number' },
                              },
                            },
                          },
                        },
                      },
                      count: { type: 'number', example: 5 },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { 
                    type: 'string',
                    oneOf: [
                      { example: 'Service ID is required' },
                      { example: 'GPS coordinates (latitude, longitude) are required' }
                    ]
                  },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/bookings': {
    post: {
      summary: 'Create a new booking',
      description: 'Create a booking with priority, issue details, photos, and location. Emergency bookings auto-set time to now + 60 minutes.',
      tags: ['Bookings'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['serviceId', 'issueDetails', 'location'],
              properties: {
                serviceId: { type: 'string', description: 'Service ID' },
                priority: { 
                  type: 'string', 
                  enum: ['emergency', 'standard'],
                  default: 'standard',
                  description: 'Emergency (60-min response) or Standard'
                },
                scheduledDate: { 
                  type: 'string', 
                  format: 'date', 
                  description: 'Booking date (YYYY-MM-DD) - Required for standard, auto-set for emergency'
                },
                scheduledTime: { 
                  type: 'string', 
                  description: 'Booking time (HH:MM) - Required for standard, auto-set for emergency'
                },
                issueDetails: {
                  type: 'string',
                  description: 'Detailed description of the issue (required)'
                },
                photos: {
                  type: 'array',
                  items: { type: 'string' },
                  maxItems: 3,
                  description: 'Array of photo URLs (max 3, upload via /api/upload first)'
                },
                location: {
                  type: 'object',
                  required: ['state', 'city', 'streetAddress', 'nearestLandmark'],
                  properties: {
                    state: { type: 'string', description: 'State' },
                    city: { type: 'string', description: 'City' },
                    streetAddress: { type: 'string', description: 'Street address' },
                    nearestLandmark: { type: 'string', description: 'Nearest landmark' },
                    latitude: { type: 'number', description: 'GPS latitude (optional)' },
                    longitude: { type: 'number', description: 'GPS longitude (optional)' },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Booking created successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Booking created successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      booking: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          customerId: { type: 'string' },
                          serviceId: { type: 'string' },
                          engineerId: { type: 'string', nullable: true },
                          scheduledDate: { type: 'string' },
                          scheduledTime: { type: 'string' },
                          priority: { type: 'string', enum: ['emergency', 'standard'] },
                          issueDetails: { type: 'string' },
                          photos: { type: 'array', items: { type: 'string' } },
                          location: { type: 'object' },
                          customerDetails: { type: 'object' },
                          status: { type: 'string', enum: ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'] },
                          totalPrice: { type: 'number' },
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
          description: 'Invalid input or incomplete profile',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { 
                    type: 'string',
                    oneOf: [
                      { example: 'Service ID, issue details, and location are required' },
                      { example: 'Priority must be either "emergency" or "standard"' },
                      { example: 'Location must include state, city, streetAddress, and nearestLandmark' },
                      { example: 'Maximum 3 photos allowed' },
                      { example: 'Please complete your profile (name, email, phone) before booking' },
                      { example: 'Booking date must be in the future' }
                    ]
                  },
                },
              },
            },
          },
        },
        '404': {
          description: 'Service not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Service not found or inactive' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
    get: {
      summary: 'Get user bookings',
      tags: ['Bookings'],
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
          schema: { type: 'string', enum: ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'] },
          description: 'Filter by status',
        },
      ],
      responses: {
        '200': {
          description: 'User bookings with pagination',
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
                        service: { type: 'object', description: 'Populated service details' },
                        engineerId: { type: 'string', nullable: true },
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
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/bookings/{id}/cancel': {
    put: {
      summary: 'Cancel booking',
      tags: ['Bookings'],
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
          description: 'Booking cancelled successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Booking cancelled successfully' },
                },
              },
            },
          },
        },
        '400': {
          description: 'Cannot cancel booking',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Only pending or confirmed bookings can be cancelled' },
                },
              },
            },
          },
        },
        '404': {
          description: 'Booking not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking not found' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/admin/bookings': {
    get: {
      summary: 'Get all bookings (Admin)',
      tags: ['Admin - Booking Management'],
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
          schema: { type: 'string', enum: ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'] },
          description: 'Filter by status',
        },
        {
          name: 'serviceId',
          in: 'query',
          schema: { type: 'string' },
          description: 'Filter by service ID',
        },
        {
          name: 'engineerId',
          in: 'query',
          schema: { type: 'string' },
          description: 'Filter by engineer ID',
        },
      ],
      responses: {
        '200': {
          description: 'All bookings with pagination',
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
                        service: { type: 'object', description: 'Populated service details' },
                        engineerId: { type: 'string', nullable: true },
                        engineer: { type: 'object', description: 'Populated engineer details' },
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
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Forbidden - Admin access required',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Forbidden - Admin access required' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/admin/bookings/{id}': {
    get: {
      summary: 'Get booking by ID (Admin)',
      tags: ['Admin - Booking Management'],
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
          description: 'Booking details',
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
                          service: { type: 'object', description: 'Populated service details' },
                          engineerId: { type: 'string', nullable: true },
                          engineer: { type: 'object', description: 'Populated engineer details' },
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
                  },
                },
              },
            },
          },
        },
        '404': {
          description: 'Booking not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking not found' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Forbidden - Admin access required',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Forbidden - Admin access required' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/admin/bookings/{id}/status': {
    put: {
      summary: 'Update booking status',
      tags: ['Admin - Booking Management'],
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
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['status'],
              properties: {
                status: {
                  type: 'string',
                  enum: ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'],
                  description: 'New booking status',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Booking status updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Booking status updated successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      booking: { type: 'object', description: 'Updated booking object' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid status',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Status must be one of: pending, confirmed, in-progress, completed, cancelled' },
                },
              },
            },
          },
        },
        '404': {
          description: 'Booking not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking not found' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Forbidden - Admin access required',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Forbidden - Admin access required' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/admin/bookings/{id}/engineers': {
    put: {
      summary: 'Assign engineers to booking',
      tags: ['Admin - Booking Management'],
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
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['engineerIds'],
              properties: {
                engineerIds: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Array of engineer IDs to assign',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Engineers assigned successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Engineers assigned successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      booking: { type: 'object', description: 'Updated booking object' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Engineer IDs must be an array' },
                },
              },
            },
          },
        },
        '404': {
          description: 'Booking or engineer not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking not found' },
                },
              },
            },
          },
        },
        '409': {
          description: 'Engineer conflict',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'One or more engineers are already booked at this time' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Forbidden - Admin access required',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Forbidden - Admin access required' },
                },
              },
            },
          },
        },
      },
    },
  },
};
