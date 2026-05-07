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
  '/api/wallet/deposit/initialize': {
    post: {
      summary: 'Initialize wallet deposit',
      description: 'Initialize a Paystack payment to deposit funds into wallet. Returns authorization URL for payment.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['amount'],
              properties: {
                amount: {
                  type: 'number',
                  example: 10000,
                  description: 'Amount to deposit in Naira (minimum ₦100)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Deposit initialized successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Deposit initialized successfully' },
                      authorizationUrl: {
                        type: 'string',
                        example: 'https://checkout.paystack.com/xxxxxxxxxx',
                        description: 'Redirect user to this URL to complete payment',
                      },
                      reference: { type: 'string', example: 'DEP-1234567890-123456' },
                      amount: { type: 'number', example: 10000 },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid amount or minimum deposit not met',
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
  '/api/wallet/deposit/verify/{reference}': {
    get: {
      summary: 'Verify wallet deposit',
      description: 'Verify Paystack payment and credit wallet balance. Call this after user completes payment.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'reference',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Payment reference from initialize endpoint',
        },
      ],
      responses: {
        '200': {
          description: 'Deposit verified and wallet credited',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Deposit successful' },
                      amount: { type: 'number', example: 10000 },
                      newBalance: { type: 'number', example: 60000 },
                      transaction: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          type: { type: 'string', example: 'deposit' },
                          amount: { type: 'number' },
                          status: { type: 'string', example: 'completed' },
                          reference: { type: 'string' },
                          balanceBefore: { type: 'number' },
                          balanceAfter: { type: 'number' },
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
          description: 'Payment verification failed',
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
  '/api/webhooks/paystack': {
    post: {
      summary: 'Paystack webhook',
      description: 'Webhook endpoint for Paystack payment notifications. Automatically credits wallet on successful payment.',
      tags: ['Wallet'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                event: { type: 'string', example: 'charge.success' },
                data: {
                  type: 'object',
                  properties: {
                    reference: { type: 'string' },
                    amount: { type: 'number' },
                    status: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Webhook processed successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      message: { type: 'string', example: 'Webhook processed' },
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
};
