import { Server as SocketIOServer } from 'socket.io';
import { getDB } from '../db/index.js';
import { logger } from './logger.js';

const onlineUsers = new Map<string, string>(); // userId -> socketId
const typingUsers = new Map<string, Set<string>>(); // chatId -> Set of userIds

export function setupSocketIO(server: any) {
  const io = new SocketIOServer(server, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:3001',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    logger.info({ socketId: socket.id }, 'Client connected');

    // User joins with their userId
    socket.on('join', (userId: string) => {
      onlineUsers.set(userId, socket.id);
      socket.data.userId = userId;
      logger.info({ userId, socketId: socket.id }, 'User joined');

      // Notify others that user is online
      socket.broadcast.emit('user_online', { userId });
    });

    // Join a specific chat room
    socket.on('join_chat', (chatId: string) => {
      socket.join(chatId);
      logger.info({ userId: socket.data.userId, chatId }, 'User joined chat');
    });

    // Leave a chat room
    socket.on('leave_chat', (chatId: string) => {
      socket.leave(chatId);
      logger.info({ userId: socket.data.userId, chatId }, 'User left chat');
    });

    // Send message
    socket.on('send_message', async (data: {
      chatId: string;
      message: string;
      mediaType?: 'text' | 'image' | 'video';
      mediaUrl?: string;
    }) => {
      try {
        const userId = socket.data.userId;

        if (!userId) {
          socket.emit('error', { message: 'User not authenticated' });
          return;
        }

        const db = await getDB();
        const chatsCollection = db.collection('chats');
        const messagesCollection = db.collection('messages');

        // Verify user is participant in chat (also check workerId for engineers)
        const engineersCollection = db.collection('engineers');
        const engProfile = await engineersCollection.findOne({ userId });
        const chat = await chatsCollection.findOne({
          id: data.chatId,
          $or: [
            { participants: { $in: [userId] } },
            ...(engProfile ? [{ workerId: engProfile.id }] : []),
          ]
        });

        if (!chat) {
          socket.emit('error', { message: 'Chat not found' });
          return;
        }

        // Validate media type and URL
        const mediaType = data.mediaType || 'text';
        if (mediaType !== 'text' && !data.mediaUrl) {
          socket.emit('error', { message: 'Media URL is required for image/video messages' });
          return;
        }

        // Create message
        const newMessage = {
          id: crypto.randomUUID(),
          chatId: data.chatId,
          senderId: userId,
          message: data.message || '', // Optional for media messages
          mediaType,
          mediaUrl: data.mediaUrl || null,
          isRead: false,
          readAt: null,
          createdAt: new Date(),
        };

        await messagesCollection.insertOne(newMessage);

        // Update chat's lastMessageAt
        await chatsCollection.updateOne(
          { id: data.chatId },
          { $set: { lastMessageAt: new Date() } }
        );

        // Emit to all users in the chat room
        io.to(data.chatId).emit('receive_message', newMessage);

        // Stop typing indicator for this user
        const typingSet = typingUsers.get(data.chatId);
        if (typingSet) {
          typingSet.delete(userId);
          io.to(data.chatId).emit('user_stopped_typing', {
            chatId: data.chatId,
            userId
          });
        }

        logger.info({
          userId,
          chatId: data.chatId,
          messageId: newMessage.id,
          mediaType
        }, 'Message sent');
      } catch (error) {
        logger.error({ error }, 'Error sending message');
        socket.emit('error', { message: 'Failed to send message' });
      }
    });

    // Typing indicator
    socket.on('typing', (data: { chatId: string }) => {
      const userId = socket.data.userId;

      if (!userId) return;

      if (!typingUsers.has(data.chatId)) {
        typingUsers.set(data.chatId, new Set());
      }

      typingUsers.get(data.chatId)!.add(userId);

      // Broadcast to others in the chat
      socket.to(data.chatId).emit('user_typing', {
        chatId: data.chatId,
        userId
      });

      logger.debug({ userId, chatId: data.chatId }, 'User typing');
    });

    // Stop typing
    socket.on('stop_typing', (data: { chatId: string }) => {
      const userId = socket.data.userId;

      if (!userId) return;

      const typingSet = typingUsers.get(data.chatId);
      if (typingSet) {
        typingSet.delete(userId);
      }

      // Broadcast to others in the chat
      socket.to(data.chatId).emit('user_stopped_typing', {
        chatId: data.chatId,
        userId
      });

      logger.debug({ userId, chatId: data.chatId }, 'User stopped typing');
    });

    // Mark messages as read
    socket.on('mark_read', async (data: { chatId: string }) => {
      try {
        const userId = socket.data.userId;

        if (!userId) return;

        const db = await getDB();
        const messagesCollection = db.collection('messages');

        // Mark all unread messages as read
        await messagesCollection.updateMany(
          {
            chatId: data.chatId,
            senderId: { $ne: userId },
            isRead: false
          },
          {
            $set: { isRead: true, readAt: new Date() }
          }
        );

        // Notify sender that messages were read
        socket.to(data.chatId).emit('messages_read', {
          chatId: data.chatId,
          readBy: userId
        });

        logger.info({ userId, chatId: data.chatId }, 'Messages marked as read');
      } catch (error) {
        logger.error({ error }, 'Error marking messages as read');
      }
    });

    // Disconnect
    socket.on('disconnect', () => {
      const userId = socket.data.userId;

      if (userId) {
        onlineUsers.delete(userId);

        // Remove from all typing indicators
        typingUsers.forEach((typingSet, chatId) => {
          if (typingSet.has(userId)) {
            typingSet.delete(userId);
            io.to(chatId).emit('user_stopped_typing', { chatId, userId });
          }
        });

        // Notify others that user is offline
        socket.broadcast.emit('user_offline', { userId });

        logger.info({ userId, socketId: socket.id }, 'User disconnected');
      }
    });
  });

  logger.info('Socket.IO server initialized');
  return io;
}
