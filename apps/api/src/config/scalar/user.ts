export const userPaths = {
  '/api/user/password': {
    put: {
      summary: 'Update user password',
      tags: ['User Profile'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['currentPassword', 'newPassword'],
              properties: {
                currentPassword: { 
                  type: 'string',
                  description: 'Current password'
                },
                newPassword: { 
                  type: 'string',
                  minLength: 8,
                  description: 'New password (minimum 8 characters)'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Password updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Password updated successfully' },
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
                  error: { type: 'string', example: 'Current password and new password are required' },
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
        '500': {
          description: 'Server error',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Failed to update password' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/user/profile': {
    get: {
      summary: 'Get user profile',
      description: 'Get authenticated user profile. If user is an engineer, also returns engineer profile data including verification status, location, bank details, and assigned services.',
      tags: ['User Profile'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'User profile (includes engineer profile if applicable)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      user: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          name: { type: 'string' },
                          email: { type: 'string', description: 'Email (read-only, cannot be changed)' },
                          phone: { type: 'string' },
                          image: { type: 'string', description: 'Profile image URL' },
                          bio: { type: 'string', description: 'User bio/about me' },
                          homeAddress: { 
                            type: 'object',
                            nullable: true,
                            description: 'Home address (optional)',
                            properties: {
                              street: { type: 'string' },
                              city: { type: 'string' },
                              state: { type: 'string' },
                              country: { type: 'string' },
                              postalCode: { type: 'string' },
                            },
                          },
                          role: { type: 'string', enum: ['user', 'admin', 'worker'] },
                          emailVerified: { type: 'boolean' },
                          createdAt: { type: 'string', format: 'date-time' },
                          updatedAt: { type: 'string', format: 'date-time' },
                        },
                      },
                      engineerProfile: {
                        type: 'object',
                        nullable: true,
                        description: 'Engineer profile data (null if user is not an engineer)',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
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
    put: {
      summary: 'Update user profile',
      description: 'Update basic user profile information (name, phone, image). Use separate /api/user/bio-address endpoint for bio and address.',
      tags: ['User Profile'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['name'],
              properties: {
                name: { 
                  type: 'string',
                  description: 'User full name'
                },
                phone: { 
                  type: 'string',
                  description: 'Phone number (optional)'
                },
                image: {
                  type: 'string',
                  description: 'Profile image URL (optional, upload via Uppy first)'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Profile updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Profile updated successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      user: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          name: { type: 'string' },
                          email: { type: 'string', description: 'Email (unchanged)' },
                          phone: { type: 'string' },
                          image: { type: 'string', description: 'Profile image URL' },
                          bio: { type: 'string', description: 'User bio' },
                          homeAddress: { 
                            type: 'object',
                            nullable: true,
                            description: 'Home address',
                          },
                          role: { type: 'string', enum: ['user', 'admin', 'worker'] },
                          emailVerified: { type: 'boolean' },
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
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Name is required' },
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
  '/api/user/bio-address': {
    get: {
      summary: 'Get bio and address',
      description: 'Get user bio and home address. Works for both customers and engineers.',
      tags: ['User Profile'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Bio and address retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      bio: { 
                        type: 'string',
                        example: 'Experienced homeowner looking for reliable professionals.',
                        description: 'User bio/about me',
                      },
                      homeAddress: { 
                        type: 'object',
                        nullable: true,
                        description: 'Home address',
                        properties: {
                          street: { type: 'string', example: '123 Main Street' },
                          city: { type: 'string', example: 'Lagos' },
                          state: { type: 'string', example: 'Lagos State' },
                          country: { type: 'string', example: 'Nigeria' },
                          postalCode: { type: 'string', example: '100001' },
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
      },
    },
    put: {
      summary: 'Update bio and address',
      description: 'Update user bio and home address. Works for both customers and engineers. Both fields are optional.',
      tags: ['User Profile'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                bio: {
                  type: 'string',
                  example: 'Experienced homeowner looking for reliable professionals.',
                  description: 'User bio/about me (optional)',
                },
                homeAddress: {
                  type: 'object',
                  nullable: true,
                  description: 'Home address (optional, set to null to remove)',
                  properties: {
                    street: { type: 'string', example: '123 Main Street' },
                    city: { type: 'string', example: 'Lagos' },
                    state: { type: 'string', example: 'Lagos State' },
                    country: { type: 'string', example: 'Nigeria' },
                    postalCode: { type: 'string', example: '100001' },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Bio and address updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Bio and address updated successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      bio: { type: 'string' },
                      homeAddress: { 
                        type: 'object',
                        nullable: true,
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
      },
    },
  },
  '/api/engineer/location': {
    put: {
      summary: 'Update engineer location',
      description: 'Update engineer GPS location. Engineer app should send location updates periodically (e.g., every 5 min  when the engineer is online only ) when online or during active bookings for accurate ETA calculation.',
      tags: ['User Profile'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['latitude', 'longitude'],
              properties: {
                latitude: {
                  type: 'number',
                  minimum: -90,
                  maximum: 90,
                  example: 6.5833,
                  description: 'GPS latitude (-90 to 90)',
                },
                longitude: {
                  type: 'number',
                  minimum: -180,
                  maximum: 180,
                  example: 3.35,
                  description: 'GPS longitude (-180 to 180)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Location updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Location updated successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      location: {
                        type: 'object',
                        properties: {
                          latitude: { type: 'number', example: 6.5833 },
                          longitude: { type: 'number', example: 3.35 },
                        },
                      },
                      lastActiveAt: { type: 'string', format: 'date-time' },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid coordinates',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: {
                    type: 'string',
                    oneOf: [
                      { example: 'Latitude and longitude must be numbers' },
                      { example: 'Latitude must be between -90 and 90' },
                      { example: 'Longitude must be between -180 and 180' },
                    ],
                  },
                },
              },
            },
          },
        },
        '403': {
          description: 'Only engineers can update location',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Only engineers can update location' },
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
};
