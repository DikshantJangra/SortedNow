export const chatPaths = {
  '/api/chats': {
    get: {
      summary: 'Get inbox',
      description: `Get inbox with all chats for authenticated user (customer or engineer). Shows list of conversations with last message preview, unread counts, and participant details.

## Socket.IO

Connect to Socket.IO for real-time messaging:

**Server URL:** \`http://localhost:3000\`

**Connection:**
\`\`\`javascript
const socket = io('http://localhost:3000');
\`\`\`

**Join a chat:**
\`\`\`javascript
socket.emit('join_chat', chatId);
\`\`\`

**Send message:**
\`\`\`javascript
// Text message
socket.emit('send_message', { 
  chatId, 
  message: 'Hello!',
  mediaType: 'text' // optional, defaults to 'text'
});

// Image message
socket.emit('send_message', { 
  chatId, 
  message: 'Check this out', // optional caption
  mediaType: 'image',
  mediaUrl: '/uploads/user123_image.jpg'
});

// Video message
socket.emit('send_message', { 
  chatId, 
  message: 'Video of the issue', // optional caption
  mediaType: 'video',
  mediaUrl: '/uploads/user123_video.mp4'
});
\`\`\`

**Receive messages:**
\`\`\`javascript
socket.on('receive_message', (message) => {
  // message: { 
  //   id, chatId, senderId, message, 
  //   mediaType: 'text' | 'image' | 'video',
  //   mediaUrl: string | null,
  //   isRead, createdAt 
  // }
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

**Online status:**
\`\`\`javascript
socket.on('user_online', ({ userId }) => {
  // User came online
});

socket.on('user_offline', ({ userId }) => {
  // User went offline
});
\`\`\``,
      tags: ['Chat'],
      security: [{ bearerAuth: [] }],
      responses: {
        '200': {
          description: 'Inbox with list of chats',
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
                                message: { type: 'string', description: 'Message text or caption' },
                                mediaType: { type: 'string', enum: ['text', 'image', 'video'], description: 'Message type' },
                                mediaUrl: { type: 'string', nullable: true, description: 'URL to image/video file' },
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
      description: 'Get paginated messages for a specific chat. Messages are separated into `customerMessages` and `engineerMessages` arrays for easy display alignment. Automatically marks messages as read when fetched.',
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
                    type: 'object',
                    properties: {
                      customerMessages: {
                        type: 'array',
                        description: 'Messages sent by the customer (display on left for engineer, right for customer)',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            chatId: { type: 'string' },
                            senderId: { type: 'string' },
                            message: { type: 'string', description: 'Message text or caption' },
                            mediaType: { type: 'string', enum: ['text', 'image', 'video'], default: 'text', description: 'Message type' },
                            mediaUrl: { type: 'string', nullable: true, description: 'URL to image/video file (required for image/video types)' },
                            isRead: { type: 'boolean' },
                            readAt: { type: 'string', format: 'date-time', nullable: true },
                            createdAt: { type: 'string', format: 'date-time' },
                          },
                        },
                      },
                      engineerMessages: {
                        type: 'array',
                        description: 'Messages sent by the engineer (display on right for engineer, left for customer)',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            chatId: { type: 'string' },
                            senderId: { type: 'string' },
                            message: { type: 'string', description: 'Message text or caption' },
                            mediaType: { type: 'string', enum: ['text', 'image', 'video'], default: 'text', description: 'Message type' },
                            mediaUrl: { type: 'string', nullable: true, description: 'URL to image/video file (required for image/video types)' },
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
              example: {
                success: true,
                data: {
                  customerMessages: [
                    {
                      id: 'msg_123',
                      chatId: 'chat_456',
                      senderId: 'user_789',
                      message: 'My AC is not cooling properly',
                      mediaType: 'text',
                      mediaUrl: null,
                      isRead: true,
                      readAt: '2026-05-09T14:30:00.000Z',
                      createdAt: '2026-05-09T14:25:00.000Z'
                    },
                    {
                      id: 'msg_124',
                      chatId: 'chat_456',
                      senderId: 'user_789',
                      message: 'Here is a photo of the issue',
                      mediaType: 'image',
                      mediaUrl: '/uploads/user789_image.jpg',
                      isRead: true,
                      readAt: '2026-05-09T14:32:00.000Z',
                      createdAt: '2026-05-09T14:31:00.000Z'
                    }
                  ],
                  engineerMessages: [
                    {
                      id: 'msg_125',
                      chatId: 'chat_456',
                      senderId: 'eng_101',
                      message: 'I can help with that. I will be there in 20 minutes',
                      mediaType: 'text',
                      mediaUrl: null,
                      isRead: true,
                      readAt: '2026-05-09T14:28:00.000Z',
                      createdAt: '2026-05-09T14:27:00.000Z'
                    }
                  ],
                  pagination: {
                    page: 1,
                    limit: 50,
                    total: 3,
                    totalPages: 1
                  }
                }
              }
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
