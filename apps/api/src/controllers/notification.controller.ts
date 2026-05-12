import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class NotificationController {
  // Get user notifications with pagination
  static async getNotifications(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '20');
      const unreadOnly = c.req.query('unreadOnly') === 'true';
      const skip = (page - 1) * limit;

      const db = await getDB();
      const notificationsCollection = db.collection('notifications');

      const query: any = { userId: user.id };
      if (unreadOnly) {
        query.isRead = false;
      }

      const [notifications, total, unreadCount] = await Promise.all([
        notificationsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        notificationsCollection.countDocuments(query),
        notificationsCollection.countDocuments({ userId: user.id, isRead: false }),
      ]);

      logger.info({ userId: user.id, count: notifications.length }, 'Fetched user notifications');

      const response: any = {
        success: true,
        data: notifications,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          unreadCount,
        },
      };

      return c.json(response, 200);
    } catch (error) {
      logger.error({ error }, 'Error fetching notifications');
      return ResponseHelper.serverError(c, 'Failed to fetch notifications');
    }
  }

  // Mark notification as read
  static async markAsRead(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const notificationId = c.req.param('id');

      const db = await getDB();
      const notificationsCollection = db.collection('notifications');

      // Get notification
      const notification = await notificationsCollection.findOne({
        id: notificationId,
        userId: user.id,
      });

      if (!notification) {
        return ResponseHelper.notFound(c, 'Notification not found');
      }

      // Update notification
      await notificationsCollection.updateOne(
        { id: notificationId },
        {
          $set: {
            isRead: true,
            readAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );

      const updatedNotification = await notificationsCollection.findOne({ id: notificationId });

      logger.info({ notificationId, userId: user.id }, 'Notification marked as read');

      return ResponseHelper.ok(c, { notification: updatedNotification }, 'Notification marked as read');
    } catch (error) {
      logger.error({ error }, 'Error marking notification as read');
      return ResponseHelper.serverError(c, 'Failed to mark notification as read');
    }
  }

  // Mark all notifications as read
  static async markAllAsRead(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const notificationsCollection = db.collection('notifications');

      // Update all unread notifications
      const result = await notificationsCollection.updateMany(
        { userId: user.id, isRead: false },
        {
          $set: {
            isRead: true,
            readAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );

      logger.info({ userId: user.id, count: result.modifiedCount }, 'All notifications marked as read');

      return ResponseHelper.ok(
        c,
        { markedCount: result.modifiedCount },
        'All notifications marked as read'
      );
    } catch (error) {
      logger.error({ error }, 'Error marking all notifications as read');
      return ResponseHelper.serverError(c, 'Failed to mark all notifications as read');
    }
  }

  // Get notification settings
  static async getSettings(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const settingsCollection = db.collection('notification_settings');

      // Get user settings or return defaults
      let settings: any = await settingsCollection.findOne({ userId: user.id });

      if (!settings) {
        // Create default settings (all false by default)
        settings = {
          id: crypto.randomUUID(),
          userId: user.id,
          bookingUpdates: false,
          messagesFromProfessionals: false,
          pushNotifications: false,
          smsAlerts: false,
          weeklyEmailDigest: false,
          promotionsAndOffers: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await settingsCollection.insertOne(settings as any);
        logger.info({ userId: user.id }, 'Created default notification settings');
      }

      logger.info({ userId: user.id }, 'Fetched notification settings');

      return ResponseHelper.ok(c, { settings });
    } catch (error) {
      logger.error({ error }, 'Error fetching notification settings');
      return ResponseHelper.serverError(c, 'Failed to fetch notification settings');
    }
  }

  // Update notification settings
  static async updateSettings(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const {
        bookingUpdates,
        messagesFromProfessionals,
        pushNotifications,
        smsAlerts,
        weeklyEmailDigest,
        promotionsAndOffers,
      } = body;

      const db = await getDB();
      const settingsCollection = db.collection('notification_settings');

      // Get existing settings
      let settings: any = await settingsCollection.findOne({ userId: user.id });

      const updateData: any = {
        updatedAt: new Date(),
      };

      // Only update provided fields
      if (typeof bookingUpdates === 'boolean') updateData.bookingUpdates = bookingUpdates;
      if (typeof messagesFromProfessionals === 'boolean')
        updateData.messagesFromProfessionals = messagesFromProfessionals;
      if (typeof pushNotifications === 'boolean') updateData.pushNotifications = pushNotifications;
      if (typeof smsAlerts === 'boolean') updateData.smsAlerts = smsAlerts;
      if (typeof weeklyEmailDigest === 'boolean') updateData.weeklyEmailDigest = weeklyEmailDigest;
      if (typeof promotionsAndOffers === 'boolean') updateData.promotionsAndOffers = promotionsAndOffers;

      if (!settings) {
        // Create new settings with provided values (defaults to false)
        const newSettings: any = {
          id: crypto.randomUUID(),
          userId: user.id,
          bookingUpdates: bookingUpdates ?? false,
          messagesFromProfessionals: messagesFromProfessionals ?? false,
          pushNotifications: pushNotifications ?? false,
          smsAlerts: smsAlerts ?? false,
          weeklyEmailDigest: weeklyEmailDigest ?? false,
          promotionsAndOffers: promotionsAndOffers ?? false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await settingsCollection.insertOne(newSettings);
        logger.info({ userId: user.id }, 'Created notification settings');
      } else {
        // Update existing settings
        await settingsCollection.updateOne({ userId: user.id }, { $set: updateData });
        logger.info({ userId: user.id }, 'Updated notification settings');
      }

      const updatedSettings = await settingsCollection.findOne({ userId: user.id });

      return ResponseHelper.ok(c, { settings: updatedSettings }, 'Notification settings updated');
    } catch (error) {
      logger.error({ error }, 'Error updating notification settings');
      return ResponseHelper.serverError(c, 'Failed to update notification settings');
    }
  }

  // Helper method to create a notification (used by other controllers)
  static async createNotification(data: {
    userId: string;
    type: string;
    title: string;
    message: string;
    relatedId?: string;
    relatedType?: string;
    actionUrl?: string;
  }) {
    try {
      const db = await getDB();
      const notificationsCollection = db.collection('notifications');

      const notification = {
        id: crypto.randomUUID(),
        userId: data.userId,
        type: data.type, // booking_update, message, payment, complaint_response, etc.
        title: data.title,
        message: data.message,
        relatedId: data.relatedId || null,
        relatedType: data.relatedType || null, // booking, chat, payment, complaint, etc.
        actionUrl: data.actionUrl || null,
        isRead: false,
        readAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await notificationsCollection.insertOne(notification);

      logger.info({ notificationId: notification.id, userId: data.userId }, 'Notification created');

      return notification;
    } catch (error) {
      logger.error({ error }, 'Error creating notification');
      throw error;
    }
  }
}
