import { Server as SocketIOServer } from 'socket.io';
import { getDB } from '../db/index.js';
import { getAuth } from '../controllers/auth/better-auth.js';
import { escapeHtml } from './security.js';
import { logger } from './logger.js';

const onlineUsers = new Map<string, Set<string>>(); // userId -> Set of socketIds
const typingUsers = new Map<string, Set<string>>(); // chatId -> Set of userIds
let ioInstance: SocketIOServer | null = null;

export function sendToUser(userId: string, event: string, data: any) {
  if (!ioInstance) return false;
  const sockets = onlineUsers.get(userId);
  if (sockets && sockets.size > 0) {
    for (const socketId of sockets) {
      ioInstance.to(socketId).emit(event, data);
    }
    return true;
  }
  return false;
}

async function authenticate(handshake: { headers: Record<string, any>; auth: Record<string, any> }) {
  const headers = new Headers();
  if (handshake.headers.cookie) headers.set('cookie', handshake.headers.cookie);
  const auth = await getAuth();
  const cookieSession = await auth.api.getSession({ headers });
  if (cookieSession) return cookieSession.user.id;

  const token = handshake.auth?.token;
  if (typeof token !== 'string' || !token) return null;
  const db = await getDB();
  const session = await db.collection('session').findOne({ token });
  if (!session || new Date(session.expiresAt) <= new Date()) return null;
  return String(session.userId);
}

async function canAccessChat(userId: string, chatId: unknown) {
  if (typeof chatId !== 'string') return false;
  const db = await getDB();
  const engineer = await db.collection('engineers').findOne({ userId });
  const chat = await db.collection('chats').findOne({
    id: chatId,
    $or: [{ participants: userId }, { customerId: userId }, ...(engineer ? [{ workerId: engineer.id }] : [])],
  });
  return !!chat;
}

export function setupSocketIO(server: any) {
  const io = new SocketIOServer(server, {
    cors: {
      origin: (process.env.CORS_ORIGIN || 'http://localhost:3001').split(','),
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });
  ioInstance = io;

  // Identity comes from the session, never from anything the client claims
  io.use(async (socket, next) => {
    try {
      const userId = await authenticate(socket.handshake);
      if (!userId) return next(new Error('Unauthorized'));
      socket.data.userId = userId;
      next();
    } catch (error) {
      logger.error({ error }, 'Socket authentication failed');
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const userId: string = socket.data.userId;
    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId)!.add(socket.id);
    socket.broadcast.emit('user_online', { userId });
    logger.info({ userId, socketId: socket.id }, 'Client connected');

    // Join a specific chat room
    socket.on('join_chat', async (chatId: string) => {
      if (!(await canAccessChat(userId, chatId).catch(() => false))) {
        socket.emit('error', { message: 'Chat not found' });
        return;
      }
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

        // Notify recipient of new message in-app & via email
        try {
          let recipientUserId = '';
          const usersCollection = db.collection('user');
          const senderUser = await usersCollection.findOne({ id: userId });
          const senderName = senderUser?.name || 'Someone';

          if (userId === chat.customerId) {
            // Recipient is the engineer
            const engineerDoc = await engineersCollection.findOne({ id: chat.workerId });
            if (engineerDoc) {
              recipientUserId = engineerDoc.userId;
            }
          } else {
            // Recipient is the customer
            recipientUserId = chat.customerId;
          }

          if (recipientUserId) {
            const recipientUser = await usersCollection.findOne({ id: recipientUserId });
            if (recipientUser && recipientUser.email) {
              // Send in-app notification
              const { NotificationController } = await import('../controllers/notification.controller.js');
              await NotificationController.createNotification({
                userId: recipientUserId,
                type: 'new_message',
                title: `New Message from ${senderName}`,
                message: data.message || 'Sent an attachment',
                relatedId: data.chatId,
                relatedType: 'chat',
                actionUrl: '/messages',
              });

              // Send email
              const { sendEmail } = await import('./email/brevo.js');
              await sendEmail({
                to: recipientUser.email,
                subject: `New Message from ${senderName} on SortedNow`,
                html: `
                  <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
                    <h2 style="color:#E8470E">New Message</h2>
                    <p>Hi <strong>${escapeHtml(recipientUser.name || 'there')}</strong>,</p>
                    <p>You have received a new message from <strong>${escapeHtml(senderName)}</strong>:</p>
                    <blockquote style="background:#f3f4f6;padding:16px;border-left:4px solid #E8470E;margin:16px 0;border-radius:4px">
                      ${data.message ? escapeHtml(data.message) : '<i>Sent an attachment</i>'}
                    </blockquote>
                    <a href="${process.env.FRONTEND_URL || 'http://localhost:3000'}/messages" style="display:inline-block;background:#E8470E;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Reply Now</a>
                  </div>
                `,
              });
            }
          }
        } catch (notifErr) {
          logger.error({ err: notifErr }, 'Error sending message notification');
        }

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

      if (!socket.rooms.has(data.chatId)) return;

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

      if (!socket.rooms.has(data.chatId)) return;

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

        if (!(await canAccessChat(userId, data.chatId))) return;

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
        const sockets = onlineUsers.get(userId);
        if (sockets) {
          sockets.delete(socket.id);
          if (sockets.size === 0) {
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
          }
        }

        logger.info({ userId, socketId: socket.id }, 'User disconnected');
      }
    });
  });

  logger.info('Socket.IO server initialized');
  return io;
}
