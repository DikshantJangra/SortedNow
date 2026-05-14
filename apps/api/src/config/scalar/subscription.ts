export const subscriptionPaths = {
    '/api/subscriptions/plans': {
        get: {
            summary: 'Get all subscription plans',
            tags: ['Subscriptions'],
            responses: {
                '200': {
                    description: 'List of available plans',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    success: { type: 'boolean', example: true },
                                    data: {
                                        type: 'object',
                                        properties: {
                                            plans: {
                                                type: 'array',
                                                items: {
                                                    type: 'object',
                                                    properties: {
                                                        id: { type: 'string', enum: ['basic', 'standard', 'premium'] },
                                                        name: { type: 'string', example: 'Basic' },
                                                        price: { type: 'number', example: 7500, description: 'Monthly price in NGN' },
                                                        description: { type: 'string' },
                                                        features: { type: 'array', items: { type: 'string' } },
                                                        durationDays: { type: 'number', example: 30 },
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
    },
    '/api/subscriptions/my': {
        get: {
            summary: 'Get my current subscription',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            responses: {
                '200': {
                    description: 'Current subscription or null',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    success: { type: 'boolean', example: true },
                                    data: {
                                        type: 'object',
                                        properties: {
                                            subscription: {
                                                type: 'object',
                                                nullable: true,
                                                properties: {
                                                    id: { type: 'string' },
                                                    planId: { type: 'string', example: 'basic' },
                                                    planName: { type: 'string', example: 'Basic' },
                                                    amount: { type: 'number', example: 7500 },
                                                    status: { type: 'string', enum: ['active', 'past_due', 'cancelled', 'expired'] },
                                                    startDate: { type: 'string', format: 'date-time' },
                                                    endDate: { type: 'string', format: 'date-time' },
                                                    autoRenew: { type: 'boolean' },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                '401': { description: 'Unauthorized' },
            },
        },
    },
    '/api/subscriptions/subscribe': {
        post: {
            summary: 'Subscribe to a plan',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            requestBody: {
                required: true,
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            required: ['planId'],
                            properties: {
                                planId: { type: 'string', enum: ['basic', 'standard', 'premium'], example: 'basic' },
                            },
                        },
                    },
                },
            },
            responses: {
                '200': {
                    description: 'Payment initialized - redirect user to authorizationUrl',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    success: { type: 'boolean', example: true },
                                    data: {
                                        type: 'object',
                                        properties: {
                                            authorizationUrl: { type: 'string', description: 'Paystack payment URL to redirect user to' },
                                            reference: { type: 'string' },
                                            plan: { type: 'object' },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                '400': { description: 'Invalid plan or already subscribed' },
                '401': { description: 'Unauthorized' },
            },
        },
    },
    '/api/subscriptions/verify/{reference}': {
        get: {
            summary: 'Verify subscription payment and activate',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            parameters: [
                {
                    name: 'reference',
                    in: 'path',
                    required: true,
                    schema: { type: 'string' },
                    description: 'Paystack payment reference',
                },
            ],
            responses: {
                '200': { description: 'Subscription activated successfully' },
                '400': { description: 'Payment verification failed' },
                '401': { description: 'Unauthorized' },
                '404': { description: 'Payment reference not found' },
            },
        },
    },
    '/api/subscriptions/change-plan': {
        put: {
            summary: 'Upgrade or downgrade subscription plan',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            requestBody: {
                required: true,
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            required: ['planId'],
                            properties: {
                                planId: { type: 'string', enum: ['basic', 'standard', 'premium'], example: 'premium' },
                            },
                        },
                    },
                },
            },
            responses: {
                '200': {
                    description: 'Plan change payment initialized',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    success: { type: 'boolean', example: true },
                                    data: {
                                        type: 'object',
                                        properties: {
                                            authorizationUrl: { type: 'string' },
                                            reference: { type: 'string' },
                                            currentPlan: { type: 'object' },
                                            newPlan: { type: 'object' },
                                            isUpgrade: { type: 'boolean' },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                '400': { description: 'No active subscription or same plan selected' },
                '401': { description: 'Unauthorized' },
            },
        },
    },
    '/api/subscriptions/cancel': {
        put: {
            summary: 'Cancel subscription',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            responses: {
                '200': {
                    description: 'Subscription cancelled - access retained until end of billing period',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    success: { type: 'boolean', example: true },
                                    data: {
                                        type: 'object',
                                        properties: {
                                            message: { type: 'string' },
                                            accessUntil: { type: 'string', format: 'date-time' },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                '401': { description: 'Unauthorized' },
                '404': { description: 'No active subscription' },
            },
        },
    },
    '/api/subscriptions/auto-renew': {
        put: {
            summary: 'Toggle auto-renew',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            requestBody: {
                required: true,
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            required: ['autoRenew'],
                            properties: {
                                autoRenew: { type: 'boolean', example: true },
                            },
                        },
                    },
                },
            },
            responses: {
                '200': { description: 'Auto-renew updated' },
                '401': { description: 'Unauthorized' },
                '404': { description: 'No active subscription' },
            },
        },
    },
    '/api/subscriptions/history': {
        get: {
            summary: 'Get subscription history',
            tags: ['Subscriptions'],
            security: [{ bearerAuth: [] }],
            parameters: [
                { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
            ],
            responses: {
                '200': { description: 'Subscription history with pagination' },
                '401': { description: 'Unauthorized' },
            },
        },
    },
    '/api/admin/subscriptions': {
        get: {
            summary: 'Get all subscriptions (Admin)',
            tags: ['Admin - Subscriptions'],
            security: [{ bearerAuth: [] }],
            parameters: [
                { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
                { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'cancelled', 'expired', 'past_due', 'pending'] } },
            ],
            responses: {
                '200': { description: 'All subscriptions with user details' },
                '401': { description: 'Unauthorized' },
                '403': { description: 'Admin access required' },
            },
        },
    },
};
