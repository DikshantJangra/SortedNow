export const chatPaths = {
  '/api/chats': {
    get: {
      summary: 'Get all user chats',
      description: `Get list of all chats for authenticated user (customer or worker) with unread message counts and last message preview.

## Socket.IO Real-Time Events

After fetching chats via REST API, connect to Socket.IO for real-time messaging:

**Connection:**
\`\`\`javascript
const socket = io('http://localhost:3000');
socket.emit('join', userId); // Join with your userId
\`\`\`

**Join a chat:**
\`\`\`javascript
socket.emit('join_chat', chatId);
\`\`\`

**Send message:**
\`\`\`javascript
socket.emit('send_message', { chatId, message: 'Hello!' });
\`\`\`

**Receive messages:**
\`\`\`javascript
socket.on('receive_message', (message) => {
  // message: { id, chatId, senderId, message, isRead, createdAt }
});
\`\`\`

**Typing indicator:**
\`\`\`javascript
// Emit when typing
socket.emit('typing', { chatId });

// Listen for others typing
socket.on('user_typing', ({ chatId, userId }) => {
  // Show "User is typing..."
});

// Emit when stopped
socket.emit('stop_typing', { chatId });

// Listen for others stopped
socket.on('user_stopped_typing', ({ chatId, userId }) => {
  // Hide typing indicator
});
\`\`\`

**Mark as read:**
\`\`\`javascript
socket.emit('mark_read', { chatId });

// Listen for read confirmation
socket.on('messages_read', ({ chatId, readBy }) => {
  // Update UI to show messages were read
});
\`\`\`

**Online status:**
\`\`\`javascript
socket.on('user_online', ({ userId }) => {
  // User came online
});

socket.on('user_offline', ({ userId }) => {
  // User went offline
});
\`\`\`

See \`SOCKET_IO_DOCUMENTATION.md\` for complete reference.`,
      tags: ['Chat'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'List of user chats',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  data: {
                    type: 'object',
                    properties: {
                      chats: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string', description: 'Chat ID' },
                            bookingId: { type: 'string', description: 'Associated booking ID' },
                            otherParticipant: {
                              type: 'object',
                              properties: {
                                id: { type: 'string' },
                                name: { type: 'string' },
                                image: { type: 'string' },
                                role: { type: 'string', enum: ['customer', 'worker'] },
                              },
                            },
                            lastMessage: {
                              type: 'object',
                              nullable: true,
                              properties: {
                                message: { type: 'string' },
                                senderId: { type: 'string' },
                                createdAt: { type: 'string', format: 'date-time' },
                              },
                            },
                            unreadCount: { type: 'number', description: 'Number of unread messages' },
                            createdAt: { type: 'string', format: 'date-time' },
                            lastMessageAt: { type: 'string', format: 'date-time' },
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
  '/api/chats/{chatId}/messages': {
    get: {
      summary: 'Get chat messages',
      description: 'Get paginated messages for a specific chat. Automatically marks messages as read when fetched.',
      tags: ['Chat'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'chatId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Chat ID',
        },
        {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', default: 1 },
          description: 'Page number',
        },
        {
          name: 'limit',
          in: 'query',
          schema: { type: 'integer', default: 50 },
          description: 'Messages per page',
        },
      ],
      responses: {
        '200': {
          description: 'Chat messages with pagination',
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
                        chatId: { type: 'string' },
                        senderId: { type: 'string' },
                        message: { type: 'string' },
                        isRead: { type: 'boolean' },
                        readAt: { type: 'string', format: 'date-time', nullable: true },
                        createdAt: { type: 'string', format: 'date-time' },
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
        '404': {
          description: 'Chat not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Chat not found' },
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
  '/api/chats/{chatId}/read': {
    put: {
      summary: 'Mark messages as read',
      description: 'Mark all unread messages in a chat as read.',
      tags: ['Chat'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'chatId',
          in: 'path',
          required: true,
          schema: { type: 'string' },
          description: 'Chat ID',
        },
      ],
      responses: {
        '200': {
          description: 'Messages marked as read',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Messages marked as read' },
                  data: {
                    type: 'object',
                    properties: {
                      markedCount: { type: 'number', description: 'Number of messages marked as read' },
                    },
                  },
                },
              },
            },
          },
        },
        '404': {
          description: 'Chat not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Chat not found' },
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
