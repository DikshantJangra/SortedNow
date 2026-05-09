export const bookingPaths = {
  '/api/bookings/available-engineers': {
    get: {
      summary: 'Get available engineers for booking',
      description: 'Get list of online engineers who can handle the booking service, sorted by distance. Includes reviews.',
      tags: ['Bookings'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'bookingId',
          in: 'query',
          required: true,
          schema: { type: 'string' },
          description: 'Booking ID to get available engineers for',
        },
      ],
      responses: {
        '200': {
          description: 'List of available engineers with reviews',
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
                            reviews: {
                              type: 'array',
                              items: {
                                type: 'object',
                                properties: {
                                  id: { type: 'string' },
                                  customerId: { type: 'string' },
                                  customerName: { type: 'string' },
                                  rating: { type: 'number', example: 5 },
                                  comment: { type: 'string' },
                                  createdAt: { type: 'string', format: 'date-time' },
                                },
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
                      { example: 'Booking ID is required' },
                      { example: 'Booking must have GPS coordinates' }
                    ]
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
      },
    },
  },
  '/api/bookings': {
    post: {
      summary: 'Create a new booking',
      description: 'Create a booking with priority, issue details, photos, and location. **Emergency bookings**: Do NOT send scheduledDate/scheduledTime - they are auto-set to now + 60 minutes. **Standard bookings**: Must provide scheduledDate and scheduledTime.',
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
                  description: 'Priority: "emergency" (60-min response, auto-scheduled) or "standard" (user provides date/time)'
                },
                scheduledDate: { 
                  type: 'string', 
                  format: 'date', 
                  description: '**REQUIRED for standard priority only**. Booking date (YYYY-MM-DD). **Do NOT send for emergency** - auto-set to today.'
                },
                scheduledTime: { 
                  type: 'string', 
                  description: '**REQUIRED for standard priority only**. Booking time (HH:MM). **Do NOT send for emergency** - auto-set to now + 60 minutes.'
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
                    latitude: { type: 'number', description: 'GPS latitude (optional but recommended)' },
                    longitude: { type: 'number', description: 'GPS longitude (optional but recommended)' },
                  },
                },
              },
              example: {
                serviceId: 'service-123',
                priority: 'emergency',
                issueDetails: 'Power outage in the entire house, urgent help needed',
                photos: ['/uploads/user123_1234567890_abc123.jpg'],
                location: {
                  state: 'Lagos',
                  city: 'Ikeja',
                  streetAddress: '15 Mobolaji Bank, Anthony Way',
                  nearestLandmark: 'Near Ikeja Mall',
                  latitude: 6.5833,
                  longitude: 3.3500
                }
              }
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Booking created successfully with available engineers',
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
                      availableEngineers: {
                        type: 'array',
                        description: 'List of available engineers sorted by distance',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            name: { type: 'string' },
                            image: { type: 'string' },
                            rating: { type: 'number' },
                            completedJobs: { type: 'number' },
                            distance: { type: 'number' },
                            location: { type: 'object' },
                            reviews: { type: 'array', items: { type: 'object' } },
                          },
                        },
                      },
                      engineersCount: { type: 'number', example: 5 },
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
      summary: 'Get user bookings with filters (Customer)',
      description: 'Get all bookings for the authenticated customer with pagination and status filtering.',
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
          name: 'filter',
          in: 'query',
          schema: { 
            type: 'string', 
            enum: ['all', 'active', 'upcoming', 'completed', 'cancelled'],
            default: 'all'
          },
          description: 'Filter bookings: "all" (default), "active" (confirmed/in-progress), "upcoming" (pending/awaiting_engineer/confirmed with future dates), "completed", "cancelled"',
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
  '/api/bookings/{id}/select-engineer': {
    put: {
      summary: 'Select engineer for booking (Customer)',
      description: 'Customer selects an engineer from available engineers list. Changes booking status from "pending" to "awaiting_engineer". Engineer must then accept or reject.',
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
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['engineerId'],
              properties: {
                engineerId: { 
                  type: 'string', 
                  description: 'Engineer ID from available engineers list' 
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Booking request sent to engineer',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Booking request sent to engineer' },
                  data: {
                    type: 'object',
                    properties: {
                      booking: { type: 'object', description: 'Updated booking with engineerId and status=awaiting_engineer' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input or booking not pending',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { 
                    type: 'string',
                    oneOf: [
                      { example: 'Engineer ID is required' },
                      { example: 'Can only select engineer for pending bookings' }
                    ]
                  },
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
                  error: { 
                    type: 'string',
                    oneOf: [
                      { example: 'Booking not found' },
                      { example: 'Engineer not found, offline, or not assigned to this service' }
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
  '/api/bookings/{id}/accept': {
    put: {
      summary: 'Accept booking (Engineer)',
      description: 'Engineer accepts a booking request. Changes status from "awaiting_engineer" to "confirmed" and creates chat.',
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
          description: 'Booking accepted successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Booking accepted successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      booking: { type: 'object', description: 'Updated booking with status=confirmed' },
                      chat: { type: 'object', description: 'Created chat between customer and engineer' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Booking not awaiting engineer response',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking is not awaiting engineer response' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Only engineers can accept bookings',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Only engineers can accept bookings' },
                },
              },
            },
          },
        },
        '404': {
          description: 'Booking not found or not assigned to you',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking not found or not assigned to you' },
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
  '/api/bookings/{id}/reject': {
    put: {
      summary: 'Reject booking (Engineer)',
      description: 'Engineer rejects a booking request. Changes status back to "pending" and removes engineer assignment. Customer can select another engineer.',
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
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                reason: { 
                  type: 'string', 
                  description: 'Optional reason for rejection' 
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Booking rejected successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Booking rejected. Customer can select another engineer.' },
                  data: {
                    type: 'object',
                    properties: {
                      booking: { type: 'object', description: 'Updated booking with status=pending and engineerId=null' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Booking not awaiting engineer response',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking is not awaiting engineer response' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Only engineers can reject bookings',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Only engineers can reject bookings' },
                },
              },
            },
          },
        },
        '404': {
          description: 'Booking not found or not assigned to you',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Booking not found or not assigned to you' },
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
  '/api/bookings/engineer/my-bookings': {
    get: {
      summary: 'Get engineer bookings (Engineer)',
      description: 'Get all bookings assigned to the authenticated engineer with pagination and status filtering.',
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
          schema: { type: 'string', enum: ['awaiting_engineer', 'confirmed', 'in-progress', 'completed', 'cancelled'] },
          description: 'Filter by status',
        },
      ],
      responses: {
        '200': {
          description: 'Engineer bookings with pagination',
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
        '403': {
          description: 'Only engineers can view engineer bookings',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Only engineers can view engineer bookings' },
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
  '/api/bookings/{id}/review': {
    post: {
      summary: 'Create review for completed booking',
      description: 'Leave a review and rating for the engineer after booking completion. Updates engineer rating.',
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
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['rating', 'comment'],
              properties: {
                rating: { 
                  type: 'number', 
                  minimum: 1,
                  maximum: 5,
                  description: 'Rating from 1 to 5' 
                },
                comment: { 
                  type: 'string', 
                  description: 'Review comment' 
                },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'Review created successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Review created successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      review: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          bookingId: { type: 'string' },
                          engineerId: { type: 'string' },
                          customerId: { type: 'string' },
                          customerName: { type: 'string' },
                          rating: { type: 'number' },
                          comment: { type: 'string' },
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
        '400': {
          description: 'Invalid input or booking not completed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { 
                    type: 'string',
                    oneOf: [
                      { example: 'Rating and comment are required' },
                      { example: 'Rating must be between 1 and 5' },
                      { example: 'Can only review completed bookings' },
                      { example: 'No engineer was assigned to this booking' }
                    ]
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
        '409': {
          description: 'Review already exists',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Review already exists for this booking' },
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
