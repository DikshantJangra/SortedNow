import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { NotificationController } from './notification.controller.js';

export class QuotationController {
  // Create quotation (worker/engineer only)
  static async createQuotation(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      // Check if user is a worker
      const isProfessional = ['Work as a Professional', 'worker', 'engineer', 'Pro Partner'].includes(user.role);
      if (!isProfessional) {
        return ResponseHelper.forbidden(c, 'Only workers can create quotations');
      }

      const body = await c.req.json();
      const { bookingId, laborFee, materials = [] } = body;

      const validationError = ResponseHelper.validateRequired(
        { bookingId, laborFee },
        ['bookingId', 'laborFee']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate labor fee is positive number
      if (laborFee < 0) {
        return ResponseHelper.badRequest(c, 'Labor fee must be a positive number');
      }

      // Validate materials array
      if (!Array.isArray(materials)) {
        return ResponseHelper.badRequest(c, 'Materials must be an array');
      }

      // Validate each material item
      for (const material of materials) {
        if (!material.name || !material.price || !material.quantity) {
          return ResponseHelper.badRequest(c, 'Each material must have name, price, and quantity');
        }
        if (material.price < 0 || material.quantity < 1) {
          return ResponseHelper.badRequest(c, 'Material price must be positive and quantity must be at least 1');
        }
      }

      // Calculate total material cost
      const materialCost = materials.reduce((total: number, item: any) => {
        return total + (item.price * item.quantity);
      }, 0);

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const quotationsCollection = db.collection('quotations');

      const engineersCollection = db.collection('engineers');

      // Get booking
      const booking = await bookingsCollection.findOne({ id: bookingId });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Fetch current user's engineer profile
      const engineer = await engineersCollection.findOne({ userId: user.id });

      // Check if user is the assigned engineer
      if (booking.engineerId !== user.id && (!engineer || booking.engineerId !== engineer.id)) {
        return ResponseHelper.forbidden(c, 'You are not assigned to this booking');
      }

      // Check if booking is confirmed or arrived
      if (!['confirmed', 'arrived', 'awaiting_quotation_approval'].includes(booking.status)) {
        return ResponseHelper.badRequest(c, 'Can only create quotation for confirmed or arrived bookings');
      }

      // Calculate totals
      const callOutFee = 10000; // Fixed call-out fee
      const totalCost = callOutFee + laborFee + materialCost;
      const platformFee = (laborFee + materialCost) * 0.2; // 20% platform fee
      const engineerPayout = callOutFee + laborFee * 0.8; // Call-out + 80% of labor
      const materialVendorPayout = materialCost * 0.8; // 80% of material cost

      // Check if quotation already exists for this booking (including rejected ones for revision)
      const existingQuotation = await quotationsCollection.findOne({
        bookingId,
        status: { $in: ['pending', 'approved', 'rejected'] },
      });

      if (existingQuotation) {
        await quotationsCollection.updateOne(
          { id: existingQuotation.id },
          {
            $set: {
              laborFee,
              materialCost,
              totalCost,
              platformFee,
              engineerPayout,
              materialVendorPayout,
              materials: materials.map((item: any) => ({
                name: item.name,
                price: item.price,
                quantity: item.quantity,
                total: item.price * item.quantity,
              })),
              status: 'pending',
              rejectionReason: null,
              updatedAt: new Date(),
            }
          }
        );

        // Update booking totals and ensure status is awaiting_quotation_approval
        await bookingsCollection.updateOne(
          { id: bookingId },
          {
            $set: {
              status: 'awaiting_quotation_approval',
              callOutFee,
              laborFee,
              materialCost,
              totalPrice: totalCost,
              platformFee,
              updatedAt: new Date(),
            }
          }
        );

        // Also update or insert the message in the chat room to the new quotation details
        const chatsCollection = db.collection('chats');
        const messagesCollection = db.collection('messages');
        const chat = await chatsCollection.findOne({ bookingId });
        if (chat) {
          const formattedMats = materials.map((item: any) => ({
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            total: item.price * item.quantity,
          }));

          const updatedQuoteObj = {
            id: existingQuotation.id,
            laborFee,
            callOutFee,
            materialCost,
            totalCost,
            materials: formattedMats,
            status: existingQuotation.status
          };

          const existingQuoteMsg = await messagesCollection.findOne({
            chatId: chat.id,
            mediaType: 'quotation',
            'quotation.id': existingQuotation.id
          });

          if (existingQuoteMsg) {
            await messagesCollection.updateOne(
              { _id: existingQuoteMsg._id },
              {
                $set: {
                  quotation: updatedQuoteObj,
                  updatedAt: new Date(),
                }
              }
            );
          } else {
            const newMessageDoc = {
              id: crypto.randomUUID(),
              chatId: chat.id,
              senderId: user.id,
              message: 'Job Quotation Details',
              mediaType: 'quotation',
              quotation: updatedQuoteObj,
              isRead: false,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            await messagesCollection.insertOne(newMessageDoc);
          }

          await chatsCollection.updateOne(
            { id: chat.id },
            {
              $set: {
                lastMessageAt: new Date(),
                updatedAt: new Date(),
              }
            }
          );
        }

        logger.info({ quotationId: existingQuotation.id, bookingId }, 'Quotation updated successfully');
        return ResponseHelper.ok(c, {
          quotation: {
            ...existingQuotation,
            laborFee,
            materialCost,
            totalCost,
            materials: materials.map((item: any) => ({
              name: item.name,
              price: item.price,
              quantity: item.quantity,
              total: item.price * item.quantity,
            })),
            status: 'pending',
            rejectionReason: null,
          }
        }, 'Quotation updated successfully');
      }

      // Create quotation
      const newQuotation = {
        id: crypto.randomUUID(),
        bookingId,
        engineerId: user.id,
        customerId: booking.customerId,
        callOutFee,
        laborFee,
        materialCost,
        totalCost,
        platformFee,
        engineerPayout,
        materialVendorPayout,
        materials: materials.map((item: any) => ({
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          total: item.price * item.quantity,
        })),
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await quotationsCollection.insertOne(newQuotation);

      // Update booking status
      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            status: 'awaiting_quotation_approval',
            quotationId: newQuotation.id,
            callOutFee: newQuotation.callOutFee,
            laborFee: newQuotation.laborFee,
            materialCost: newQuotation.materialCost,
            totalPrice: newQuotation.totalCost,
            platformFee: newQuotation.platformFee,
            updatedAt: new Date(),
          },
        }
      );

      // Create a message in the chat room between the engineer and customer
      const chatsCollection = db.collection('chats');
      const messagesCollection = db.collection('messages');
      const chat = await chatsCollection.findOne({ bookingId });

      if (chat) {
        const existingQuoteMsg = await messagesCollection.findOne({
          chatId: chat.id,
          mediaType: 'quotation',
          'quotation.id': newQuotation.id
        });

        if (!existingQuoteMsg) {
          const newMessageDoc = {
            id: crypto.randomUUID(),
            chatId: chat.id,
            senderId: user.id,
            message: 'Job Quotation Details',
            mediaType: 'quotation',
            quotation: {
              id: newQuotation.id,
              laborFee: newQuotation.laborFee,
              callOutFee: newQuotation.callOutFee,
              materialCost: newQuotation.materialCost,
              totalCost: newQuotation.totalCost,
              materials: newQuotation.materials,
              status: newQuotation.status
            },
            isRead: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          await messagesCollection.insertOne(newMessageDoc);

          await chatsCollection.updateOne(
            { id: chat.id },
            {
              $set: {
                lastMessageAt: new Date(),
                updatedAt: new Date(),
              }
            }
          );
        }
      }

      logger.info(
        {
          quotationId: newQuotation.id,
          bookingId,
          engineerId: user.id,
          totalCost,
        },
        'Quotation created'
      );

      return ResponseHelper.created(c, { quotation: newQuotation }, 'Quotation created successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating quotation');
      return ResponseHelper.serverError(c, 'Failed to create quotation');
    }
  }

  // Get quotation by booking ID
  static async getQuotationByBooking(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('bookingId');

      const db = await getDB();
      const quotationsCollection = db.collection('quotations');
      const bookingsCollection = db.collection('bookings');

      // Get booking to verify user access
      const booking = await bookingsCollection.findOne({ id: bookingId });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Check if user is customer, assigned engineer, or admin
      const engineersCollection = db.collection('engineers');
      const engineerProfile = await engineersCollection.findOne({ userId: user.id });
      const isEngineer = engineerProfile && booking.engineerId === engineerProfile.id;
      if (booking.customerId !== user.id && !isEngineer && user.role !== 'admin') {
        return ResponseHelper.forbidden(c, 'You do not have access to this quotation');
      }

      // Get quotation
      const quotation = await quotationsCollection.findOne({ bookingId });

      if (!quotation) {
        return ResponseHelper.ok(c, { quotation: null }, 'No quotation found for this booking');
      }

      logger.info({ quotationId: quotation.id, bookingId, userId: user.id }, 'Fetched quotation');

      return ResponseHelper.ok(c, { quotation });
    } catch (error) {
      logger.error({ error }, 'Error fetching quotation');
      return ResponseHelper.serverError(c, 'Failed to fetch quotation');
    }
  }

  // Approve quotation (customer only)
  static async approveQuotation(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const quotationId = c.req.param('id');

      const db = await getDB();
      const quotationsCollection = db.collection('quotations');
      const bookingsCollection = db.collection('bookings');
      const walletsCollection = db.collection('wallets');

      // Get quotation
      const quotation = await quotationsCollection.findOne({ id: quotationId });

      if (!quotation) {
        return ResponseHelper.notFound(c, 'Quotation not found');
      }

      // Check if user is the customer
      if (quotation.customerId !== user.id) {
        return ResponseHelper.forbidden(c, 'Only the customer can approve quotations');
      }

      // Check if quotation is pending
      if (quotation.status !== 'pending') {
        return ResponseHelper.badRequest(c, 'Only pending quotations can be approved');
      }

      // Get customer wallet
      const wallet = await walletsCollection.findOne({ userId: user.id });

      // Update quotation status
      await quotationsCollection.updateOne(
        { id: quotationId },
        {
          $set: {
            status: 'approved',
            customerApprovedAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );

      // Update booking status
      await bookingsCollection.updateOne(
        { id: quotation.bookingId },
        {
          $set: {
            status: 'payment_pending',
            callOutFee: quotation.callOutFee,
            laborFee: quotation.laborFee,
            materialCost: quotation.materialCost,
            totalPrice: quotation.totalCost,
            platformFee: quotation.platformFee,
            updatedAt: new Date(),
          },
        }
      );

      const updatedQuotation = await quotationsCollection.findOne({ id: quotationId });

      logger.info(
        {
          quotationId,
          bookingId: quotation.bookingId,
          customerId: user.id,
          totalCost: quotation.totalCost,
          walletBalance: wallet?.balance ?? 0,
        },
        'Quotation approved'
      );

      return ResponseHelper.ok(
        c,
        {
          quotation: updatedQuotation,
          walletBalance: wallet?.balance ?? 0,
          message: 'Quotation approved. Please proceed to payment.',
        },
        'Quotation approved successfully'
      );
    } catch (error) {
      logger.error({ error }, 'Error approving quotation');
      return ResponseHelper.serverError(c, 'Failed to approve quotation');
    }
  }

  // Reject quotation (customer only)
  static async rejectQuotation(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const quotationId = c.req.param('id');
      const body = await c.req.json();
      const { reason } = body;

      const db = await getDB();
      const quotationsCollection = db.collection('quotations');
      const bookingsCollection = db.collection('bookings');

      // Get quotation
      const quotation = await quotationsCollection.findOne({ id: quotationId });

      if (!quotation) {
        return ResponseHelper.notFound(c, 'Quotation not found');
      }

      // Check if user is the customer
      if (quotation.customerId !== user.id) {
        return ResponseHelper.forbidden(c, 'Only the customer can reject quotations');
      }

      // Check if quotation is pending
      if (quotation.status !== 'pending') {
        return ResponseHelper.badRequest(c, 'Only pending quotations can be rejected');
      }

      // Update quotation status
      await quotationsCollection.updateOne(
        { id: quotationId },
        {
          $set: {
            status: 'rejected',
            rejectionReason: reason || 'No reason provided',
            updatedAt: new Date(),
          },
        }
      );

      // Update booking status back to arrived
      await bookingsCollection.updateOne(
        { id: quotation.bookingId },
        {
          $set: {
            status: 'arrived',
            updatedAt: new Date(),
          },
        }
      );

      const booking = await bookingsCollection.findOne({ id: quotation.bookingId });

      // Notify engineer of quotation rejection
      if (quotation.engineerId) {
        await NotificationController.createNotification({
          userId: quotation.engineerId,
          type: 'bookingUpdates',
          title: 'Quotation Rejected',
          message: `Your quotation for booking #${quotation.bookingId.slice(-6).toUpperCase()} (${booking?.service?.name || 'Service'}) has been rejected by the customer. Reason: ${reason || 'No reason provided'}.`,
          relatedId: quotation.bookingId,
          relatedType: 'booking',
          actionUrl: `/bookings/${quotation.bookingId}`,
        });
      }

      const updatedQuotation = await quotationsCollection.findOne({ id: quotationId });

      logger.info(
        {
          quotationId,
          bookingId: quotation.bookingId,
          customerId: user.id,
          reason,
        },
        'Quotation rejected'
      );

      return ResponseHelper.ok(c, { quotation: updatedQuotation }, 'Quotation rejected successfully');
    } catch (error) {
      logger.error({ error }, 'Error rejecting quotation');
      return ResponseHelper.serverError(c, 'Failed to reject quotation');
    }
  }

  // Revise quotation (worker/engineer only)
  static async reviseQuotation(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      // Check if user is a worker
      const isProfessional = ['Work as a Professional', 'worker', 'engineer', 'Pro Partner'].includes(user.role);
      if (!isProfessional) {
        return ResponseHelper.forbidden(c, 'Only workers can revise quotations');
      }

      const quotationId = c.req.param('id');
      const body = await c.req.json();
      const { laborFee, materials = [] } = body;

      const validationError = ResponseHelper.validateRequired(
        { laborFee },
        ['laborFee']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate labor fee is positive number
      if (laborFee < 0) {
        return ResponseHelper.badRequest(c, 'Labor fee must be a positive number');
      }

      // Validate materials array
      if (!Array.isArray(materials)) {
        return ResponseHelper.badRequest(c, 'Materials must be an array');
      }

      // Validate each material item
      for (const material of materials) {
        if (!material.name || !material.price || !material.quantity) {
          return ResponseHelper.badRequest(c, 'Each material must have name, price, and quantity');
        }
        if (material.price < 0 || material.quantity < 1) {
          return ResponseHelper.badRequest(c, 'Material price must be positive and quantity must be at least 1');
        }
      }

      // Calculate total material cost
      const materialCost = materials.reduce((total: number, item: any) => {
        return total + (item.price * item.quantity);
      }, 0);

      const db = await getDB();
      const quotationsCollection = db.collection('quotations');
      const bookingsCollection = db.collection('bookings');

      // Get quotation
      const quotation = await quotationsCollection.findOne({ id: quotationId });

      if (!quotation) {
        return ResponseHelper.notFound(c, 'Quotation not found');
      }

      // Check if user is the engineer
      if (quotation.engineerId !== user.id) {
        return ResponseHelper.forbidden(c, 'You can only revise your own quotations');
      }

      // Check if quotation is rejected
      if (quotation.status !== 'rejected') {
        return ResponseHelper.badRequest(c, 'Only rejected quotations can be revised');
      }

      // Calculate new totals
      const callOutFee = 10000;
      const totalCost = callOutFee + laborFee + materialCost;
      const platformFee = (laborFee + materialCost) * 0.2;
      const engineerPayout = callOutFee + laborFee * 0.8;
      const materialVendorPayout = materialCost * 0.8;

      // Update quotation
      await quotationsCollection.updateOne(
        { id: quotationId },
        {
          $set: {
            laborFee,
            materialCost,
            totalCost,
            platformFee,
            engineerPayout,
            materialVendorPayout,
            materials: materials.map((item: any) => ({
              name: item.name,
              price: item.price,
              quantity: item.quantity,
              total: item.price * item.quantity,
            })),
            status: 'pending',
            rejectionReason: null,
            updatedAt: new Date(),
          },
        }
      );

      // Update booking status
      await bookingsCollection.updateOne(
        { id: quotation.bookingId },
        {
          $set: {
            status: 'awaiting_quotation_approval',
            updatedAt: new Date(),
          },
        }
      );

      const updatedQuotation = await quotationsCollection.findOne({ id: quotationId });

      logger.info(
        {
          quotationId,
          bookingId: quotation.bookingId,
          engineerId: user.id,
          newTotalCost: totalCost,
        },
        'Quotation revised'
      );

      return ResponseHelper.ok(c, { quotation: updatedQuotation }, 'Quotation revised successfully');
    } catch (error) {
      logger.error({ error }, 'Error revising quotation');
      return ResponseHelper.serverError(c, 'Failed to revise quotation');
    }
  }
}
