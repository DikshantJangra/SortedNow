export const authPaths = {
  '/api/auth/sign-in/email': {
    post: {
      summary: 'Sign in with email and password',
      tags: ['Authentication'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', format: 'email' },
                password: { type: 'string', minLength: 8 },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Login successful',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      user: { type: 'object' },
                      session: { type: 'object' },
                      token: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
        '401': {
          description: 'Invalid credentials',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Invalid credentials' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/sign-up/email': {
    post: {
      summary: 'Sign up with email and password',
      tags: ['Authentication'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password', 'name'],
              properties: {
                email: { type: 'string', format: 'email' },
                password: { type: 'string', minLength: 8 },
                name: { type: 'string' },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'User created successfully. Verification email sent.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'User created successfully. Verification email sent.' },
                },
              },
            },
          },
        },
        '400': {
          description: 'User already exists',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'User already exists' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/verify-email': {
    post: {
      summary: 'Verify email address',
      tags: ['Authentication'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['token'],
              properties: {
                token: { 
                  type: 'string',
                  description: 'Verification token from email link'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Email verified successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Email verified successfully' },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid or expired token',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Invalid or expired token' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/forget-password': {
    post: {
      summary: 'Request password reset',
      tags: ['Authentication'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email'],
              properties: {
                email: { 
                  type: 'string', 
                  format: 'email',
                  description: 'Email address to send reset link'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Password reset email sent',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Password reset email sent' },
                },
              },
            },
          },
        },
        '404': {
          description: 'User not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'User not found' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/reset-password': {
    post: {
      summary: 'Reset password with token',
      tags: ['Authentication'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['token', 'password'],
              properties: {
                token: { 
                  type: 'string',
                  description: 'Reset token from email link'
                },
                password: { 
                  type: 'string', 
                  minLength: 8,
                  description: 'New password'
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Password reset successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Password reset successfully' },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid or expired token',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Invalid or expired token' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/sign-out': {
    post: {
      summary: 'Sign out current user',
      tags: ['Authentication'],
      responses: {
        '200': {
          description: 'Signed out successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Signed out successfully' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/get-session': {
    get: {
      summary: 'Get current session',
      tags: ['Authentication'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Current session',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      user: { type: 'object' },
                      session: { type: 'object' },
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
};
