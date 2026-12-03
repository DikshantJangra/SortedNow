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
  '/api/wallet/banks': {
    get: {
      summary: 'Get list of Nigerian banks',
      description: 'Get a list of all Nigerian banks supported by Paystack. Use this endpoint to get bank codes for bank account operations. No authentication required.',
      tags: ['Wallet'],
      responses: {
        '200': {
          description: 'Banks list retrieved successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Banks list fetched successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      banks: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            name: { type: 'string', example: 'Access Bank' },
                            code: { type: 'string', example: '044' },
                            slug: { type: 'string', example: 'access-bank' },
                            active: { type: 'boolean', example: true },
                            country: { type: 'string', example: 'Nigeria' },
                            currency: { type: 'string', example: 'NGN' },
                            type: { type: 'string', example: 'nuban' },
                          },
                        },
                      },
                      count: { type: 'integer', example: 30 },
                    },
                  },
                },
              },
            },
          },
        },
        '500': {
          description: 'Failed to fetch banks list',
        },
      },
    },
  },
  '/api/wallet/bank-account': {
    post: {
      summary: 'Add bank account',
      description: 'Add and verify bank account details for withdrawals. Account is verified with Paystack (₦100 fee) and must match user\'s profile name. Use GET /api/wallet/banks to get list of valid bank names and codes.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['accountNumber', 'accountName', 'bankName', 'bankCode'],
              properties: {
                accountNumber: {
                  type: 'string',
                  example: '0123456789',
                  description: 'Bank account number (10 digits)',
                },
                accountName: {
                  type: 'string',
                  example: 'John Doe',
                  description: 'Account holder name (optional - will be verified with Paystack)',
                },
                bankName: {
                  type: 'string',
                  example: 'Access Bank',
                  description: 'Bank name (get from /api/wallet/banks endpoint)',
                },
                bankCode: {
                  type: 'string',
                  example: '044',
                  description: 'Bank code (optional - auto-fetched from bank name if not provided)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Bank account verified and added successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Bank account verified and added successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      bankDetails: {
                        type: 'object',
                        properties: {
                          accountNumber: { type: 'string' },
                          accountName: { type: 'string', description: 'Verified account name from Paystack' },
                          bankName: { type: 'string' },
                          bankCode: { type: 'string' },
                          verified: { type: 'boolean', example: true },
                          verifiedAt: { type: 'string', format: 'date-time' },
                          addedAt: { type: 'string', format: 'date-time' },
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
          description: 'Invalid account number, verification failed, or account name mismatch',
        },
        '401': {
          description: 'Unauthorized',
        },
        '404': {
          description: 'Wallet not found',
        },
      },
    },
    get: {
      summary: 'Get bank account',
      description: 'Get saved and verified bank account details.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Bank account details retrieved',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      bankDetails: {
                        type: 'object',
                        nullable: true,
                        properties: {
                          accountNumber: { type: 'string' },
                          accountName: { type: 'string', description: 'Verified account name from Paystack' },
                          bankName: { type: 'string' },
                          bankCode: { type: 'string' },
                          verified: { type: 'boolean', example: true },
                          verifiedAt: { type: 'string', format: 'date-time' },
                          addedAt: { type: 'string', format: 'date-time' },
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
    put: {
      summary: 'Update bank account',
      description: 'Update and verify existing bank account details. Account is verified with Paystack (₦100 fee) and must match user\'s profile name. Use GET /api/wallet/banks to get list of valid bank names and codes.',
      tags: ['Wallet'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['accountNumber', 'accountName', 'bankName', 'bankCode'],
              properties: {
                accountNumber: {
                  type: 'string',
                  example: '0123456789',
                  description: 'Bank account number (10 digits)',
                },
                accountName: {
                  type: 'string',
                  example: 'John Doe',
                  description: 'Account holder name (optional - will be verified with Paystack)',
                },
                bankName: {
                  type: 'string',
                  example: 'Access Bank',
                  description: 'Bank name (get from /api/wallet/banks endpoint)',
                },
                bankCode: {
                  type: 'string',
                  example: '044',
                  description: 'Bank code (optional - auto-fetched from bank name if not provided)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Bank account verified and updated successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Bank account verified and updated successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      bankDetails: {
                        type: 'object',
                        properties: {
                          accountNumber: { type: 'string' },
                          accountName: { type: 'string', description: 'Verified account name from Paystack' },
                          bankName: { type: 'string' },
                          bankCode: { type: 'string' },
                          verified: { type: 'boolean', example: true },
                          verifiedAt: { type: 'string', format: 'date-time' },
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
          description: 'Invalid account number, verification failed, or account name mismatch',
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
  '/api/wallet/withdraw': {
    post: {
      summary: 'Withdraw funds (Engineers only)',
      description: 'Withdraw earnings from wallet to bank account. Only available for engineers. Requires bank account to be added first. Minimum withdrawal: ₦1,000.',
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
                  example: 50000,
                  description: 'Amount to withdraw in Naira (minimum ₦1,000)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Withdrawal successful',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      message: {
                        type: 'string',
                        example: 'Withdrawal successful. Funds will be transferred to your bank account within 24 hours.',
                      },
                      amount: { type: 'number', example: 50000 },
                      newBalance: { type: 'number', example: 74300 },
                      reference: { type: 'string', example: 'WTH-1234567890-abc123' },
                      bankDetails: {
                        type: 'object',
                        properties: {
                          accountName: { type: 'string', example: 'John Doe' },
                          accountNumber: { type: 'string', example: '0123456789' },
                          bankName: { type: 'string', example: 'Access Bank' },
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
          description: 'Invalid amount, insufficient balance, or bank account not added',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Only engineers can withdraw funds',
        },
        '404': {
          description: 'Wallet not found',
        },
      },
    },
  },
  '/api/wallet/top-up': {
    post: {
      summary: 'Top-up wallet (Customers only)',
      description: 'Add funds to wallet via Paystack payment. Only available for customers. Returns authorization URL for payment. Minimum top-up: ₦100.',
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
                  description: 'Amount to top-up in Naira (minimum ₦100)',
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Top-up initialized successfully',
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
          description: 'Invalid amount or minimum top-up not met',
        },
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Only customers can top-up wallet',
        },
        '404': {
          description: 'Wallet not found',
        },
      },
    },
  },
};
