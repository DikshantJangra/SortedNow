export const notificationPaths = {
  '/api/notifications': {
    get: {
      summary: 'Get user notifications',
      description: 'Get all notifications for the authenticated user with pagination. Can filter for unread only.',
      tags: ['Notifications'],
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
          name: 'unreadOnly',
          in: 'query',
          schema: { type: 'boolean', default: false },
          description: 'Filter for unread notifications only',
        },
      ],
      responses: {
        '200': {
          description: 'User notifications with pagination',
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
                        userId: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: ['booking_update', 'message', 'payment', 'complaint_response', 'review', 'system'],
                          example: 'booking_update',
                        },
                        title: { type: 'string', example: 'Booking Confirmed' },
                        message: { type: 'string', example: 'Your booking has been confirmed by the engineer.' },
                        relatedId: { type: 'string', nullable: true, description: 'ID of related entity (booking, chat, etc.)' },
                        relatedType: { type: 'string', nullable: true, enum: ['booking', 'chat', 'payment', 'complaint'], example: 'booking' },
                        actionUrl: { type: 'string', nullable: true, example: '/bookings/123', description: 'URL to navigate to when notification is clicked' },
                        isRead: { type: 'boolean', example: false },
                        readAt: { type: 'string', format: 'date-time', nullable: true },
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
                      unreadCount: { type: 'integer', description: 'Total number of unread notifications' },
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
  '/api/notifications/{id}/read': {
    put: {
      summary: 'Mark notification as read',
      description: 'Mark a specific notification as read.',
      tags: ['Notifications'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Notification ID',
        },
      ],
      responses: {
        '200': {
          description: 'Notification marked as read',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Notification marked as read' },
                  data: {
                    type: 'object',
                    properties: {
                      notification: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          type: { type: 'string' },
                          title: { type: 'string' },
                          message: { type: 'string' },
                          isRead: { type: 'boolean', example: true },
                          readAt: { type: 'string', format: 'date-time' },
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
          description: 'Notification not found',
        },
      },
    },
  },
  '/api/notifications/read-all': {
    put: {
      summary: 'Mark all notifications as read',
      description: 'Mark all unread notifications as read for the authenticated user.',
      tags: ['Notifications'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'All notifications marked as read',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'All notifications marked as read' },
                  data: {
                    type: 'object',
                    properties: {
                      markedCount: { type: 'integer', example: 5, description: 'Number of notifications marked as read' },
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
  '/api/notifications/settings': {
    get: {
      summary: 'Get notification settings',
      description: 'Get notification preferences for the authenticated user. Returns default settings (all false) if none exist.',
      tags: ['Notifications'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Notification settings',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      settings: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          bookingUpdates: { type: 'boolean', example: false, description: 'Status changes, engineer arrival, job completion' },
                          messagesFromProfessionals: { type: 'boolean', example: false, description: 'New messages in active bookings' },
                          pushNotifications: { type: 'boolean', example: false, description: 'Receive push notifications on device' },
                          smsAlerts: { type: 'boolean', example: false, description: 'SMS notifications to registered phone' },
                          weeklyEmailDigest: { type: 'boolean', example: false, description: 'Summary of bookings and activity' },
                          promotionsAndOffers: { type: 'boolean', example: false, description: 'Deals, discounts, and new service announcements' },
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
      },
    },
    put: {
      summary: 'Update notification settings',
      description: 'Update notification preferences for the authenticated user. Only provided fields will be updated.',
      tags: ['Notifications'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                bookingUpdates: { type: 'boolean', description: 'Status changes, engineer arrival, job completion' },
                messagesFromProfessionals: { type: 'boolean', description: 'New messages in active bookings' },
                pushNotifications: { type: 'boolean', description: 'Receive push notifications on device' },
                smsAlerts: { type: 'boolean', description: 'SMS notifications to registered phone' },
                weeklyEmailDigest: { type: 'boolean', description: 'Summary of bookings and activity' },
                promotionsAndOffers: { type: 'boolean', description: 'Deals, discounts, and new service announcements' },
              },
              example: {
                bookingUpdates: true,
                messagesFromProfessionals: true,
                pushNotifications: true,
                smsAlerts: false,
                weeklyEmailDigest: true,
                promotionsAndOffers: false,
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'Notification settings updated',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Notification settings updated' },
                  data: {
                    type: 'object',
                    properties: {
                      settings: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          userId: { type: 'string' },
                          bookingUpdates: { type: 'boolean' },
                          messagesFromProfessionals: { type: 'boolean' },
                          pushNotifications: { type: 'boolean' },
                          smsAlerts: { type: 'boolean' },
                          weeklyEmailDigest: { type: 'boolean' },
                          promotionsAndOffers: { type: 'boolean' },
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
      },
    },
  },
};
