import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class BookingController {
  // Create booking (authenticated users)
  static async createBooking(c: Context) {
    try {
      const user = c.get('user');
      const body = await c.req.json();
      const {
        serviceId,
        scheduledDate,
        scheduledTime,
        notes = ''
      } = body;

      const validationError = ResponseHelper.validateRequired(
        { serviceId, scheduledDate, scheduledTime },
        ['serviceId', 'scheduledDate', 'scheduledTime']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Check if user has complete profile
      if (!user.name || !user.email || !user.phone || !user.address) {
        return ResponseHelper.badRequest(c, 'Please complete your profile (name, email, phone, address) before booking');
      }

      const db = await getDB();
      const servicesCollection = db.collection('services');
      const bookingsCollection = db.collection('bookings');

      // Verify service exists and is active
      const service = await servicesCollection.findOne({ id: serviceId, isActive: true });
      if (!service) {
        return ResponseHelper.notFound(c, 'Service not found or inactive');
      }

      // Validate date is in the future
      const bookingDateTime = new Date(`${scheduledDate}T${scheduledTime}`);
      if (bookingDateTime <= new Date()) {
        return ResponseHelper.badRequest(c, 'Booking date must be in the future');
      }

      const newBooking = {
        id: crypto.randomUUID(),
        customerId: user.id,
        serviceId,
        engineerIds: [], // Will be assigned by admin later
        scheduledDate,
        scheduledTime,
        customerDetails: {
          name: user.name,
          email: user.email,
          phone: user.phone,
          address: user.address
        },
        status: 'pending',
        notes,
        totalPrice: service.price,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await bookingsCollection.insertOne(newBooking);

      logger.info({ bookingId: newBooking.id, customerId: user.id, serviceId }, 'Booking created');

      return ResponseHelper.created(c, { booking: newBooking }, 'Booking created successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating booking');
      return ResponseHelper.serverError(c, 'Failed to create booking');
    }
  }

  // Get user's bookings (authenticated users)
  static async getUserBookings(c: Context) {
    try {
      const user = c.get('user');
      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const status = c.req.query('status');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      const filter: any = { customerId: user.id };
      if (status) {
        filter.status = status;
      }

      const [bookings, total] = await Promise.all([
        bookingsCollection
          .find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        bookingsCollection.countDocuments(filter),
      ]);

      // Populate service details
      const servicesCollection = db.collection('services');
      for (const booking of bookings) {
        const service = await servicesCollection.findOne({ id: booking.serviceId });
        booking.service = service;
      }

      logger.info({ customerId: user.id, count: bookings.length }, 'Fetched user bookings');

      return ResponseHelper.paginated(
        c,
        bookings,
        {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        }
      );
    } catch (error) {
      logger.error({ error }, 'Error fetching user bookings');
      return ResponseHelper.serverError(c, 'Failed to fetch bookings');
    }
  }

  // Cancel booking (authenticated users)
  static async cancelBooking(c: Context) {
    try {
      const user = c.get('user');
      const bookingId = c.req.param('id');

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      const booking = await bookingsCollection.findOne({
        id: bookingId,
        customerId: user.id
      });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      if (!['pending', 'confirmed'].includes(booking.status)) {
        return ResponseHelper.badRequest(c, 'Only pending or confirmed bookings can be cancelled');
      }

      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            status: 'cancelled',
            updatedAt: new Date(),
          },
        }
      );

      logger.info({ bookingId, customerId: user.id }, 'Booking cancelled');

      return ResponseHelper.ok(c, null, 'Booking cancelled successfully');
    } catch (error) {
      logger.error({ error }, 'Error cancelling booking');
      return ResponseHelper.serverError(c, 'Failed to cancel booking');
    }
  }

  // Get all bookings (admin only)
  static async getAllBookings(c: Context) {
    try {
      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const status = c.req.query('status');
      const serviceId = c.req.query('serviceId');
      const engineerId = c.req.query('engineerId');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      const filter: any = {};
      if (status) filter.status = status;
      if (serviceId) filter.serviceId = serviceId;
      if (engineerId) filter.engineerIds = { $in: [engineerId] };

      const [bookings, total] = await Promise.all([
        bookingsCollection
          .find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        bookingsCollection.countDocuments(filter),
      ]);

      // Populate service and engineer details
      const servicesCollection = db.collection('services');
      const engineersCollection = db.collection('engineers');

      for (const booking of bookings) {
        const service = await servicesCollection.findOne({ id: booking.serviceId });
        booking.service = service;

        if (booking.engineerIds.length > 0) {
          const engineers = await engineersCollection
            .find({ id: { $in: booking.engineerIds } })
            .toArray();
          booking.engineers = engineers;
        } else {
          booking.engineers = [];
        }
      }

      logger.info({ page, limit, total, filters: { status, serviceId, engineerId } }, 'Fetched all bookings');

      return ResponseHelper.paginated(
        c,
        bookings,
        {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        }
      );
    } catch (error) {
      logger.error({ error }, 'Error fetching all bookings');
      return ResponseHelper.serverError(c, 'Failed to fetch bookings');
    }
  }

  // Get booking by ID (admin only)
  static async getBookingById(c: Context) {
    try {
      const bookingId = c.req.param('id');
      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      const booking = await bookingsCollection.findOne({ id: bookingId });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Populate service and engineer details
      const servicesCollection = db.collection('services');
      const engineersCollection = db.collection('engineers');

      const service = await servicesCollection.findOne({ id: booking.serviceId });
      booking.service = service;

      if (booking.engineerIds.length > 0) {
        const engineers = await engineersCollection
          .find({ id: { $in: booking.engineerIds } })
          .toArray();
        booking.engineers = engineers;
      } else {
        booking.engineers = [];
      }

      logger.info({ bookingId }, 'Fetched booking by ID');

      return ResponseHelper.ok(c, { booking });
    } catch (error) {
      logger.error({ error }, 'Error fetching booking');
      return ResponseHelper.serverError(c, 'Failed to fetch booking');
    }
  }

  // Update booking status (admin only)
  static async updateBookingStatus(c: Context) {
    try {
      const bookingId = c.req.param('id');
      const body = await c.req.json();
      const { status } = body;

      const validStatuses = ['pending', 'confirmed', 'in-progress', 'completed', 'cancelled'];
      if (!status || !validStatuses.includes(status)) {
        return ResponseHelper.badRequest(c, `Status must be one of: ${validStatuses.join(', ')}`);
      }

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      const booking = await bookingsCollection.findOne({ id: bookingId });
      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            status,
            updatedAt: new Date(),
          },
        }
      );

      const updatedBooking = await bookingsCollection.findOne({ id: bookingId });

      logger.info({ bookingId, oldStatus: booking.status, newStatus: status }, 'Booking status updated');

      return ResponseHelper.ok(c, { booking: updatedBooking }, 'Booking status updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error updating booking status');
      return ResponseHelper.serverError(c, 'Failed to update booking status');
    }
  }

  // Assign engineers to booking (admin only)
  static async assignEngineers(c: Context) {
    try {
      const bookingId = c.req.param('id');
      const body = await c.req.json();
      const { engineerIds } = body;

      if (!Array.isArray(engineerIds)) {
        return ResponseHelper.badRequest(c, 'Engineer IDs must be an array');
      }

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const engineersCollection = db.collection('engineers');

      const booking = await bookingsCollection.findOne({ id: bookingId });
      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Verify all engineers exist and are active
      if (engineerIds.length > 0) {
        const engineers = await engineersCollection
          .find({ id: { $in: engineerIds }, isActive: true })
          .toArray();

        if (engineers.length !== engineerIds.length) {
          return ResponseHelper.notFound(c, 'One or more engineers not found or inactive');
        }

        // Check for engineer availability (basic check - same date/time)
        const conflictingBookings = await bookingsCollection
          .find({
            id: { $ne: bookingId },
            engineerIds: { $in: engineerIds },
            scheduledDate: booking.scheduledDate,
            scheduledTime: booking.scheduledTime,
            status: { $in: ['confirmed', 'in-progress'] }
          })
          .toArray();

        if (conflictingBookings.length > 0) {
          return ResponseHelper.conflict(c, 'One or more engineers are already booked at this time');
        }
      }

      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            engineerIds,
            updatedAt: new Date(),
          },
        }
      );

      const updatedBooking = await bookingsCollection.findOne({ id: bookingId });

      logger.info({ bookingId, engineerIds }, 'Engineers assigned to booking');

      return ResponseHelper.ok(c, { booking: updatedBooking }, 'Engineers assigned successfully');
    } catch (error) {
      logger.error({ error }, 'Error assigning engineers');
      return ResponseHelper.serverError(c, 'Failed to assign engineers');
    }
  }
}