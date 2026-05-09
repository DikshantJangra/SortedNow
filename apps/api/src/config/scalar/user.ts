export const userPaths = {
  '/api/user/password': {
    put: {
      summary: 'Update user password',
      tags: ['User - Profile'],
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
      tags: ['User - Profile'],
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
      description: 'Update user profile information. Note: Email cannot be changed for security reasons. Address removed - bookings now use detailed location. Use Uppy for image uploads.',
      tags: ['User - Profile'],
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
};
