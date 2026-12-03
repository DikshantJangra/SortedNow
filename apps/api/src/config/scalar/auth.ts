// NOTE: The default Better Auth sign-up endpoint (/api/auth/sign-up/email) is BLOCKED
// Users must use the custom /api/signup-with-role endpoint instead

export const authPaths = {
  '/api/signup-with-role': {
    post: {
      summary: 'Sign up with email, password, and role selection',
      description: 'Custom sign-up endpoint with role selection. The default Better Auth sign-up endpoint is disabled.',
      tags: [' Authentication'],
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
                phone: {
                  type: 'string',
                  description: 'Phone number (optional)',
                  required: false
                },
                role: {
                  type: 'string',
                  enum: ['user', 'admin', 'worker'],
                  default: 'user',
                  description: 'User role (optional, defaults to "user")',
                  required: false
                },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'User created successfully. Verification code sent to your email.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'User created successfully. Verification code sent to your email.' },
                  data: {
                    type: 'object',
                    properties: {
                      user: {
                        type: 'object',
                        properties: {
                          id: { type: 'string', example: '6a03469242cdab13a9d1df5d' },
                          email: { type: 'string', example: 'user@example.com' },
                          name: { type: 'string', example: 'John Doe' },
                          role: { type: 'string', example: 'user' },
                          emailVerified: { type: 'boolean', example: false },
                          phone: { type: 'string', example: '+1234567890' },
                          createdAt: { type: 'string', example: '2026-05-12T15:26:10.309Z' },
                          updatedAt: { type: 'string', example: '2026-05-12T15:26:10.309Z' },
                          banned: { type: 'boolean', example: false },
                        },
                      },
                      session: {
                        type: 'null',
                        description: 'Session object (null for new registrations)',
                        example: null
                      },
                      token: {
                        type: 'string',
                        description: 'Bearer token for authentication - use this in Authorization header',
                        example: 'quwLuehVPQnMeJXXv8v1KGuQgrmB1Qwz'
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input or user already exists',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: {
                    type: 'string',
                    oneOf: [
                      { example: 'Email, password, and name are required' },
                      { example: 'Role must be one of: user, admin, worker' },
                      { example: 'User already exists' }
                    ]
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/sign-in/social': {
    post: {
      summary: 'Sign in with social provider (Google, etc.)',
      tags: ['Authentication - Social'],
      description: 'Initiates social authentication flow. Returns OAuth URL for redirect or direct redirect based on disableRedirect parameter.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['provider'],
              properties: {
                provider: {
                  type: 'string',
                  enum: ['google'],
                  description: 'Social provider to use for authentication',
                  example: 'google'
                },
                callbackURL: {
                  type: 'string',
                  description: 'URL to redirect after successful authentication (optional)',
                  example: '/dashboard'
                },
                disableRedirect: {
                  type: 'boolean',
                  description: 'If true, returns OAuth URL instead of redirecting (optional)',
                  default: false,
                  example: true
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'OAuth URL returned (when disableRedirect is true)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  url: {
                    type: 'string',
                    description: 'Google OAuth authorization URL',
                    example: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=...'
                  },
                  redirect: {
                    type: 'boolean',
                    example: false
                  },
                },
              },
            },
          },
        },
        '302': {
          description: 'Redirect to OAuth provider (when disableRedirect is false or not provided)',
        },
        '400': {
          description: 'Invalid provider or missing configuration',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: {
                    type: 'string',
                    example: 'Invalid provider or provider not configured'
                  },
                },
              },
            },
          },
        },
        '401': {
          description: 'Authentication failed',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: {
                    type: 'string',
                    example: 'Authentication failed'
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/sign-in/email': {
    post: {
      summary: 'Sign in with email and password',
      tags: [' Authentication'],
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
  '/api/auth/verify-email': {
    post: {
      summary: 'Verify email with code',
      description: 'Verify email address using the 6-digit code sent to your email after registration. User must be signed in.',
      tags: [' Authentication'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['code'],
              properties: {
                code: {
                  type: 'string',
                  description: '6-digit verification code from email (case-insensitive)',
                  example: '123456',
                  minLength: 6,
                  maxLength: 6,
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
          description: 'Invalid or expired code',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Invalid or expired verification code' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized - User not signed in',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Please sign in to verify your email' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/auth/resend-verification': {
    post: {
      summary: 'Resend verification code',
      description: 'Request a new 6-digit verification code to be sent to your email. User must be signed in.',
      tags: [' Authentication'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {},
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Verification code sent successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Verification code sent to your email' },
                },
              },
            },
          },
        },
        '400': {
          description: 'Email already verified or invalid',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Email already verified' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized - User not signed in',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Please sign in to resend verification code' },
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
  '/api/auth/request-password-reset': {
    post: {
      summary: 'Request password reset',
      tags: [' Authentication'],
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
      tags: [' Authentication'],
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
      tags: [' Authentication'],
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
      tags: [' Authentication'],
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
