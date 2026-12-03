export const dashboardPaths = {
  '/api/engineer/dashboard': {
    get: {
      summary: 'Get engineer dashboard (Engineer only)',
      description: 'Get dashboard statistics and data for the authenticated engineer including earnings, completed jobs, active requests, ratings, and service breakdown.',
      tags: ['Engineer - Dashboard'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Engineer dashboard data',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      stats: {
                        type: 'object',
                        properties: {
                          totalEarnings: { type: 'number', example: 124300, description: 'Total earnings from completed jobs (₦)' },
                          completedJobs: { type: 'number', example: 25, description: 'Number of completed bookings' },
                          activeRequests: { type: 'number', example: 3, description: 'Number of awaiting_engineer bookings' },
                          avgRating: { type: 'number', example: 4.8, description: 'Average rating from reviews' },
                          totalReviews: { type: 'number', example: 20, description: 'Total number of reviews' },
                        },
                      },
                      recentRequests: {
                        type: 'array',
                        description: 'List of recent awaiting_engineer bookings (last 10)',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            customerId: { type: 'string' },
                            serviceId: { type: 'string' },
                            service: { type: 'object', description: 'Service details' },
                            scheduledDate: { type: 'string' },
                            scheduledTime: { type: 'string' },
                            priority: { type: 'string', enum: ['emergency', 'standard'] },
                            issueDetails: { type: 'string' },
                            location: { type: 'object' },
                            customerDetails: { type: 'object' },
                            status: { type: 'string', example: 'awaiting_engineer' },
                            createdAt: { type: 'string', format: 'date-time' },
                          },
                        },
                      },
                      serviceBreakdown: {
                        type: 'array',
                        description: 'Completed jobs grouped by service category',
                        items: {
                          type: 'object',
                          properties: {
                            categoryId: { type: 'string' },
                            categoryName: { type: 'string', example: 'Electrical' },
                            count: { type: 'number', example: 15, description: 'Number of completed jobs in this category' },
                            percentage: { type: 'number', example: 60.0, description: 'Percentage of total completed jobs' },
                            services: {
                              type: 'array',
                              items: {
                                type: 'object',
                                properties: {
                                  serviceId: { type: 'string' },
                                  serviceName: { type: 'string', example: 'Wiring Installation' },
                                  count: { type: 'number', example: 8 },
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
        '401': {
          description: 'Unauthorized',
        },
        '403': {
          description: 'Only engineers can access this dashboard',
        },
        '404': {
          description: 'Engineer profile not found',
        },
      },
    },
  },
};
