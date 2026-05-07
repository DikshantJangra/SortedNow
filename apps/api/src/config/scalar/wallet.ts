export const walletPaths = {
  '/api/wallet': {
    get: {
      summary: 'Get user wallet',
      description: 'Get wallet details for the authenticated user including balance and statistics.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Wallet details retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      wallet: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          balance: { type: 'number', example: 50000 },
                          totalDeposits: { type: 'number', example: 100000 },
                          totalWithdrawals: { type: 'number', example: 30000 },
                          totalSpent: { type: 'number', example: 20000 },
                          currency: { type: 'string', example: 'NGN' },
                          status: { type: 'string', enum: ['active', 'suspended', 'frozen'] },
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
        },
        '404': {
          description: 'Wallet not found',
        },
      },
    },
  },
  '/api/wallet/balance': {
    get: {
      summary: 'Get wallet balance',
      description: 'Get current available balance in the wallet.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Balance retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      balance: { type: 'number', example: 50000 },
                      currency: { type: 'string', example: 'NGN' },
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
  '/api/wallet/statistics': {
    get: {
      summary: 'Get wallet statistics',
      description: 'Get detailed statistics about wallet transactions and balances.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Statistics retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      statistics: {
                        type: 'object',
                        properties: {
                          balance: { type: 'number', example: 50000 },
                          totalDeposits: { type: 'number', example: 100000 },
                          totalWithdrawals: { type: 'number', example: 30000 },
                          totalSpent: { type: 'number', example: 20000 },
                          currency: { type: 'string', example: 'NGN' },
                          transactionStats: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                type: { type: 'string', example: 'deposit' },
                                count: { type: 'number', example: 5 },
                                totalAmount: { type: 'number', example: 100000 },
                              },
                            },
                          },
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
  },
  '/api/wallet/transactions': {
    get: {
      summary: 'Get transaction history',
      description: 'Get paginated list of wallet transactions with optional filtering by type.',
      tags: ['Wallet'],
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
        {
          name: 'type',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['deposit', 'withdrawal', 'payment', 'refund', 'escrow_hold', 'escrow_release'],
          },
          description: 'Filter by transaction type',
        },
      ],
      responses: {
        '200': {
          description: 'Transactions retrieved successfully',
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
                        walletId: { type: 'string' },
                        userId: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: ['deposit', 'withdrawal', 'payment', 'refund', 'escrow_hold', 'escrow_release'],
                        },
                        amount: { type: 'number', example: 10000 },
                        balanceBefore: { type: 'number', example: 40000 },
                        balanceAfter: { type: 'number', example: 50000 },
                        status: { type: 'string', enum: ['pending', 'completed', 'failed', 'cancelled'] },
                        reference: { type: 'string' },
                        description: { type: 'string' },
                        metadata: { type: 'object' },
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
        },
      },
    },
  },
  '/api/wallet/transactions/{id}': {
    get: {
      summary: 'Get transaction by ID',
      description: 'Get details of a specific transaction.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Transaction ID',
        },
      ],
      responses: {
        '200': {
          description: 'Transaction retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      transaction: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          walletId: { type: 'string' },
                          userId: { type: 'string' },
                          type: { type: 'string' },
                          amount: { type: 'number' },
                          balanceBefore: { type: 'number' },
                          balanceAfter: { type: 'number' },
                          status: { type: 'string' },
                          reference: { type: 'string' },
                          description: { type: 'string' },
                          metadata: { type: 'object' },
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
        },
        '404': {
          description: 'Transaction not found',
        },
      },
    },
  },
};
