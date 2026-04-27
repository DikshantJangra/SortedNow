export const userPaths = {
  '/api/user/password': {
    put: {
      summary: 'Update user password',
      tags: ['User'],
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
        '200': { description: 'Password updated successfully' },
        '400': { description: 'Invalid input' },
        '401': { description: 'Unauthorized' },
        '500': { description: 'Failed to update password' },
      },
    },
  },
};
