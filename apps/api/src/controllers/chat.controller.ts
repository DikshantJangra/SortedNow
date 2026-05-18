import { Context } from 'hono';
import { ObjectId } from 'mongodb';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class ChatController {
  // Get all chats for authenticated user
  static async getUserChats(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const chatsCollection = db.collection('chats');

      // Find chats where user is a participant
      // Also check workerId for engineers (workerId stores engineer profile ID, need to match by userId)
      const engineersCollection = db.collection('engineers');
      const engineerProfile = await engineersCollection.findOne({ userId: user.id });

      const chatQuery: any = { $or: [{ participants: { $in: [user.id] } }] }
      if (engineerProfile) {
        chatQuery.$or.push({ workerId: engineerProfile.id })
      }

      const chats = await chatsCollection
        .find(chatQuery)
        .sort({ lastMessageAt: -1 })
        .toArray();

      // Get user details for each chat
      const usersCollection = db.collection('user');
      const messagesCollection = db.collection('messages');
      const bookingsCollection = db.collection('bookings');

      const chatsWithDetails = await Promise.all(
        chats.map(async (chat: any) => {
          // Get the other participant — use customerId/workerId directly for reliability
          let otherParticipant = null;
          let engDoc = null;
          const isCustomer = chat.customerId === user.id;
 
          if (isCustomer) {
            // User is customer — other is the engineer (workerId → engineer profile → user account)
            if (chat.workerId) {
              engDoc = await engineersCollection.findOne({ id: chat.workerId });
              if (engDoc) {
                let engUser = await usersCollection.findOne({ id: engDoc.userId });
                if (!engUser) {
                  engUser = await usersCollection.findOne({ _id: engDoc.userId });
                }
                if (!engUser) {
                  try {
                    engUser = await usersCollection.findOne({ _id: new ObjectId(engDoc.userId) });
                  } catch (e) {}
                }
                otherParticipant = engUser || engDoc;
              }
            }
          } else {
            // User is engineer — other is the customer
            // customerId may be a Better Auth string id OR a MongoDB ObjectId string (_id)
            if (chat.customerId) {
              const cid = chat.customerId.toString();
              otherParticipant = await usersCollection.findOne({ id: cid });
              if (!otherParticipant && ObjectId.isValid(cid)) {
                otherParticipant = await usersCollection.findOne({ _id: new ObjectId(cid) });
              }
            }
            // Fallback: search participants array
            if (!otherParticipant && chat.participants?.length) {
              for (const pid of chat.participants) {
                const pidStr = pid?.toString();
                if (pidStr === engineerProfile?.id) continue;
                let candidate = await usersCollection.findOne({ id: pidStr });
                if (!candidate && ObjectId.isValid(pidStr)) {
                  candidate = await usersCollection.findOne({ _id: new ObjectId(pidStr) });
                }
                if (candidate) { otherParticipant = candidate; break; }
              }
            }
          }

          // Get last message
          const lastMessage = await messagesCollection
            .findOne({ chatId: chat.id }, { sort: { createdAt: -1 } });

          // Get unread count
          const unreadCount = await messagesCollection.countDocuments({
            chatId: chat.id,
            senderId: { $ne: user.id },
            isRead: false
          });

          // Get booking details
          const booking = await bookingsCollection.findOne({ id: chat.bookingId });

          return {
            id: chat.id,
            bookingId: chat.bookingId,
            booking: booking ? {
              id: booking.id,
              status: booking.status,
              priority: booking.priority,
              serviceId: booking.serviceId,
              isAccepted: booking.status !== 'awaiting_engineer', // Show if engineer has accepted
            } : null,
            otherParticipant: otherParticipant ? {
              id: otherParticipant.id || otherParticipant._id?.toString(),
              name: otherParticipant.name,
              email: otherParticipant.email || '',
              image: otherParticipant.image || (otherParticipant as any).idDocument || engDoc?.idDocument || '',
              role: chat.customerId === user.id ? 'worker' : 'customer'
            } : null,
            lastMessage: lastMessage ? {
              message: lastMessage.message,
              mediaType: lastMessage.mediaType || 'text',
              mediaUrl: lastMessage.mediaUrl || null,
              senderId: lastMessage.senderId,
              createdAt: lastMessage.createdAt
            } : null,
            unreadCount,
            createdAt: chat.createdAt,
            lastMessageAt: chat.lastMessageAt,
          };
        })
      );

      logger.info({ userId: user.id, chatsCount: chatsWithDetails.length }, 'Fetched user chats');

      return ResponseHelper.ok(c, { chats: chatsWithDetails });
    } catch (error) {
      logger.error({ error }, 'Error fetching user chats');
      return ResponseHelper.serverError(c, 'Failed to fetch chats');
    }
  }

  // Get messages for a specific chat
  static async getChatMessages(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const chatId = c.req.param('chatId');
      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '50');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const chatsCollection = db.collection('chats');
      const messagesCollection = db.collection('messages');

      // Verify user is participant in this chat (check both userId and engineerProfile.id)
      const engineersCol = db.collection('engineers');
      const engProfile = await engineersCol.findOne({ userId: user.id });
      const chat = await chatsCollection.findOne({
        id: chatId,
        $or: [
          { participants: { $in: [user.id] } },
          ...(engProfile ? [{ workerId: engProfile.id }] : []),
        ]
      });

      if (!chat) {
        return ResponseHelper.notFound(c, 'Chat not found');
      }

      // Get messages with pagination
      const [messages, total] = await Promise.all([
        messagesCollection
          .find({ chatId })
          .sort({ createdAt: 1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        messagesCollection.countDocuments({ chatId })
      ]);

      // Mark messages as read
      await messagesCollection.updateMany(
        { chatId, senderId: { $ne: user.id }, isRead: false },
        { $set: { isRead: true, readAt: new Date() } }
      );

      logger.info({ userId: user.id, chatId, totalMessages: messages.length }, 'Fetched chat messages');

      return ResponseHelper.ok(c, {
        customerMessages: messages.filter((m: any) => m.senderId === chat.customerId),
        engineerMessages: messages.filter((m: any) => m.senderId !== chat.customerId),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching chat messages');
      return ResponseHelper.serverError(c, 'Failed to fetch messages');
    }
  }

  // Mark messages as read
  static async markMessagesAsRead(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const chatId = c.req.param('chatId');

      const db = await getDB();
      const chatsCollection = db.collection('chats');
      const messagesCollection = db.collection('messages');

      // Verify user is participant in this chat
      const engCol = db.collection('engineers');
      const ep = await engCol.findOne({ userId: user.id });
      const chat = await chatsCollection.findOne({
        id: chatId,
        $or: [
          { participants: { $in: [user.id] } },
          ...(ep ? [{ workerId: ep.id }] : []),
        ]
      });

      if (!chat) {
        return ResponseHelper.notFound(c, 'Chat not found');
      }

      // Mark all unread messages as read
      const result = await messagesCollection.updateMany(
        {
          chatId,
          senderId: { $ne: user.id },
          isRead: false
        },
        {
          $set: { isRead: true, readAt: new Date() }
        }
      );

      logger.info({ userId: user.id, chatId, markedCount: result.modifiedCount }, 'Marked messages as read');

      return ResponseHelper.ok(c, { markedCount: result.modifiedCount }, 'Messages marked as read');
    } catch (error) {
      logger.error({ error }, 'Error marking messages as read');
      return ResponseHelper.serverError(c, 'Failed to mark messages as read');
    }
  }
}
