import { escapeHtml } from '../lib/security.js';
import { Context } from 'hono';
import { ObjectId } from 'mongodb';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { NotificationController } from './notification.controller.js';
import { sendEmail } from '../lib/email/brevo.js';

export class BookingController {
  // Create booking (authenticated users)
  static async createBooking(c: Context) {
    try {
      const user = c.get('user');
      const body = await c.req.json();

      // Support legacy single serviceId payloads as fallback
      if (!body.serviceIds && body.serviceId) {
        body.serviceIds = [body.serviceId];
      }

      const {
        serviceIds,
        scheduledDate,
        scheduledTime,
        priority = 'standard',
        issueDetails,
        photos = [],
        location,
      } = body;

      // Validate required fields based on priority
      let requiredFields = ['serviceIds', 'issueDetails', 'location'];
      if (priority === 'standard') {
        requiredFields.push('scheduledDate', 'scheduledTime');
      }

      const validationError = ResponseHelper.validateRequired(
        body,
        requiredFields
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      if (!Array.isArray(serviceIds) || serviceIds.length === 0) {
        return ResponseHelper.badRequest(c, 'serviceIds must be a non-empty array');
      }

      // Validate priority
      const validPriorities = ['emergency', 'standard'];
      if (!validPriorities.includes(priority)) {
        return ResponseHelper.badRequest(c, 'Priority must be either "emergency" or "standard"');
      }

      // Validate location fields
      if (!location.state || !location.city || !location.streetAddress || !location.nearestLandmark) {
        return ResponseHelper.badRequest(c, 'Location must include state, city, streetAddress, and nearestLandmark');
      }

      // Validate GPS coordinates if provided
      if (location.latitude !== undefined && location.longitude !== undefined) {
        if (typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
          return ResponseHelper.badRequest(c, 'GPS coordinates must be numbers');
        }
      }

      // Validate photos (max 3, must be URLs)
      if (photos.length > 3) {
        return ResponseHelper.badRequest(c, 'Maximum 3 photos allowed');
      }

      // Check if user has complete profile
      if (!user.name || !user.email || !user.phone) {
        return ResponseHelper.badRequest(c, 'Please complete your profile (name, email, phone) before booking');
      }

      const db = await getDB();
      const servicesCollection = db.collection('services');
      const bookingsCollection = db.collection('bookings');
      const walletsCollection = db.collection('wallets');
      const transactionsCollection = db.collection('transactions');

      // Verify all services exist and are active
      const servicesDocs = await servicesCollection.find({ id: { $in: serviceIds }, isActive: true }).toArray();
      if (servicesDocs.length !== serviceIds.length) {
        return ResponseHelper.notFound(c, 'One or more services not found or inactive');
      }
      const service = servicesDocs[0]; // use first for categoryId lookup

      // Check monthly booking limit for standard bookings
      if (priority === 'standard') {
        const { SUBSCRIPTION_PLANS } = await import('./subscription.controller.js');
        const subscriptionsCollection = db.collection('subscriptions');
        const subscription = await subscriptionsCollection.findOne({
          userId: user.id,
          status: { $in: ['active', 'past_due'] },
        });

        if (!subscription) {
          return ResponseHelper.badRequest(c, 'Active subscription required for standard bookings');
        }

        const plan = SUBSCRIPTION_PLANS[subscription.planId as keyof typeof SUBSCRIPTION_PLANS];
        if (plan && plan.monthlyBookingLimit !== -1) {
          // Count bookings since the current subscription started (not calendar month)
          // so that renewing/upgrading resets the counter
          const countFrom = subscription.startDate ? new Date(subscription.startDate) : (() => {
            const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d;
          })();

          const monthlyCount = await bookingsCollection.countDocuments({
            customerId: user.id,
            priority: 'standard',
            status: { $nin: ['cancelled'] },
            createdAt: { $gte: countFrom },
          });

          if (monthlyCount >= plan.monthlyBookingLimit) {
            return ResponseHelper.badRequest(
              c,
              `You have reached your ${plan.name} plan limit of ${plan.monthlyBookingLimit} booking${plan.monthlyBookingLimit > 1 ? 's' : ''} per month. Upgrade your plan for more bookings.`
            );
          }
        }
      }

      // Check for emergency booking fee
      const EMERGENCY_FEE = 10000; // ₦10,000
      // const PLATFORM_FEE_PERCENTAGE = 0.20; // 20%

      if (priority === 'emergency') {
        // Check if user has sufficient wallet balance
        const wallet = await walletsCollection.findOne({ userId: user.id });

        if (!wallet) {
          return ResponseHelper.badRequest(c, 'Wallet not found. Please contact support.');
        }

        if (wallet.balance < EMERGENCY_FEE) {
          return ResponseHelper.badRequest(
            c,
            `Insufficient wallet balance. Emergency booking requires ₦${EMERGENCY_FEE.toLocaleString()}. Current balance: ₦${wallet.balance.toLocaleString()}`
          );
        }

        // Deduct emergency fee from wallet
        await walletsCollection.updateOne(
          { userId: user.id },
          {
            $inc: { balance: -EMERGENCY_FEE },
            $set: { updatedAt: new Date() },
          }
        );

        // Create transaction record for emergency fee
        const emergencyTransaction = {
          id: crypto.randomUUID(),
          userId: user.id,
          type: 'emergency_fee',
          amount: -EMERGENCY_FEE,
          status: 'completed',
          description: 'Emergency booking fee',
          metadata: {
            serviceIds,
            priority: 'emergency',
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await transactionsCollection.insertOne(emergencyTransaction);

        logger.info(
          { userId: user.id, amount: EMERGENCY_FEE, transactionId: emergencyTransaction.id },
          'Emergency fee deducted from wallet'
        );
      }

      // Handle emergency vs standard booking
      let finalScheduledDate = scheduledDate;
      let finalScheduledTime = scheduledTime;

      if (priority === 'emergency') {
        // Auto-set to current time + 60 minutes
        const now = new Date();
        const emergencyTime = new Date(now.getTime() + 60 * 60 * 1000); // +60 minutes

        finalScheduledDate = emergencyTime.toISOString().split('T')[0]; // YYYY-MM-DD
        finalScheduledTime = emergencyTime.toTimeString().slice(0, 5); // HH:MM
      } else {
        // Validate date is in the future for standard bookings
        const bookingDateTime = new Date(`${scheduledDate}T${scheduledTime}`);
        if (bookingDateTime <= new Date()) {
          return ResponseHelper.badRequest(c, 'Booking date must be in the future');
        }
      }

      const newBooking = {
        id: crypto.randomUUID(),
        customerId: user.id,
        serviceIds,
        engineerId: null, // Will be selected by user from available engineers
        scheduledDate: finalScheduledDate,
        scheduledTime: finalScheduledTime,
        priority,
        issueDetails,
        photos,
        location: {
          state: location.state,
          city: location.city,
          streetAddress: location.streetAddress,
          nearestLandmark: location.nearestLandmark,
          latitude: location.latitude || null,
          longitude: location.longitude || null,
        },
        customerDetails: {
          name: user.name,
          email: user.email,
          phone: user.phone,
        },
        status: 'pending',
        totalPrice: 0, // Initial price is 0, will be updated after quotation/engineer selection
        emergencyFee: priority === 'emergency' ? EMERGENCY_FEE : 0,
        emergencyFeePaid: priority === 'emergency',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await bookingsCollection.insertOne(newBooking);

      logger.info({ bookingId: newBooking.id, customerId: user.id, serviceIds, priority }, 'Booking created');

      // Get available engineers for this booking
      const engineersCollection = db.collection('engineers');
      const reviewsCollection = db.collection('reviews');

      const userLatitude = location.latitude || 0;
      const userLongitude = location.longitude || 0;

      logger.info({ serviceIds, userLatitude, userLongitude }, '🔍 Searching for engineers — query params');

      // Find verified active engineers — match by assignedServices OR assignedCategories
      const categoryId = service?.categoryId;

      // DEBUG: dump all engineers raw to see their actual field values
      const allEngineersRaw = await engineersCollection.find({}).toArray();
      logger.info({
        total: allEngineersRaw.length,
        engineers: allEngineersRaw.map((e: any) => ({
          id: e.id,
          name: e.name,
          isActive: e.isActive,
          verificationStatus: e.verificationStatus,
          assignedServices: e.assignedServices,
          assignedCategories: e.assignedCategories,
          categoryId: e.categoryId,
          category: e.category,
        }))
      }, '🗄️ ALL engineers in DB (raw dump)');

      const allEngineers = await engineersCollection.find({
        isActive: true,
        isVerified: true,
        verificationStatus: 'approved',
      }).toArray();

      const engineers = allEngineers.filter((eng: any) => {
        const services = eng.assignedServices || []
        const cats = eng.assignedCategories || []
        return serviceIds.some((id: string) => services.includes(id)) ||
          (categoryId && cats.includes(categoryId)) ||
          (categoryId && eng.category === categoryId)
      })

      logger.info({
        totalFound: engineers.length,
        categoryId,
        engineers: engineers.map((e: any) => ({
          id: e.id,
          name: e.name,
          isOnline: e.isOnline,
          isActive: e.isActive,
          verificationStatus: e.verificationStatus,
          assignedServices: e.assignedServices,
          assignedCategories: e.assignedCategories,
          lat: e.location?.latitude,
          lng: e.location?.longitude,
        }))
      }, '👷 Engineers matching query');

      // Calculate distance and get reviews for each engineer
      const engineersWithDetails = await Promise.all(
        engineers.map(async (engineer: any) => {
          const distance = calculateDistance(
            userLatitude,
            userLongitude,
            engineer.location.latitude,
            engineer.location.longitude
          );

          // Get reviews for this engineer
          const reviews = await reviewsCollection
            .find({ engineerId: engineer.id })
            .sort({ createdAt: -1 })
            .limit(5) // Get last 5 reviews
            .toArray();

          return {
            id: engineer.id,
            name: engineer.name,
            image: engineer.image,
            rating: engineer.rating || 0,
            completedJobs: engineer.completedJobs || 0,
            distance: parseFloat(distance.toFixed(2)), // in km
            location: {
              latitude: engineer.location.latitude,
              longitude: engineer.location.longitude,
            },
            reviews: reviews.map((review: any) => ({
              id: review.id,
              customerId: review.customerId,
              customerName: review.customerName,
              rating: review.rating,
              comment: review.comment,
              createdAt: review.createdAt,
            })),
          };
        })
      );

      // Sort by distance (closest first)
      engineersWithDetails.sort((a, b) => a.distance - b.distance);

      logger.info({
        engineersCount: engineersWithDetails.length,
        engineers: engineersWithDetails.map(e => ({ id: e.id, name: e.name, distance: e.distance }))
      }, '✅ Final engineers returned to client');

      return ResponseHelper.created(c, {
        booking: newBooking,
        availableEngineers: engineersWithDetails,
        engineersCount: engineersWithDetails.length
      }, 'Booking created successfully');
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
      const filter = c.req.query('filter'); // all, active, upcoming, completed, cancelled
      const skip = (page - 1) * limit;

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      const query: any = { customerId: user.id };

      // Apply filter
      if (filter) {
        switch (filter) {
          case 'active':
            query.status = { $in: ['confirmed', 'in-progress'] };
            break;
          case 'upcoming':
            query.status = { $in: ['pending', 'awaiting_engineer', 'confirmed'] };
            // Filter for future dates
            const now = new Date();
            query.scheduledDate = { $gte: now.toISOString().split('T')[0] };
            break;
          case 'completed':
            query.status = 'completed';
            break;
          case 'cancelled':
            query.status = 'cancelled';
            break;
          case 'all':
          default:
            // No status filter - return all
            break;
        }
      }

      const [bookings, total] = await Promise.all([
        bookingsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        bookingsCollection.countDocuments(query),
      ]);

      // Populate service and engineer details
      for (const booking of bookings) {
        await BookingController.populateBookingDetails(booking, db);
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

      if (!['pending', 'awaiting_engineer', 'confirmed'].includes(booking.status)) {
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
      const usersCollection = db.collection('user'); // Declare usersCollection here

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
      for (const booking of bookings) {
        await BookingController.populateBookingDetails(booking, db);
        // Additionally populate customer details for admin view
        if (booking.customerId) {
          const customer = await usersCollection.findOne({ id: booking.customerId });
          booking.customer = customer;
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

  // Get booking by ID for a specific user (authenticated users)
  static async getUserBookingById(c: Context) {
    try {
      const user = c.get('user');
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('id');
      const db = await getDB();
      const bookingsCollection = db.collection('bookings');

      let booking = null;
      if (user.role === 'worker') {
        const engineersCollection = db.collection('engineers');
        let engineer = await engineersCollection.findOne({ userId: user.id });
        if (!engineer) {
          engineer = await engineersCollection.findOne({ _id: user.id });
        }
        if (!engineer) {
          try {
            const { ObjectId } = await import('mongodb');
            engineer = await engineersCollection.findOne({ _id: new ObjectId(user.id) });
          } catch (e) { }
        }
        if (engineer) {
          booking = await bookingsCollection.findOne({
            id: bookingId,
            $or: [
              { engineerId: engineer.id },
              { engineerIds: engineer.id }
            ]
          });
        }
      }

      if (!booking) {
        booking = await bookingsCollection.findOne({ id: bookingId, customerId: user.id });
      }

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Populate service and engineer details (reusing logic from getBookingById)
      await BookingController.populateBookingDetails(booking, db);

      logger.info({ bookingId, customerId: user.id }, 'Fetched user booking by ID');

      return ResponseHelper.ok(c, { booking });
    } catch (error) {
      logger.error({ error, bookingId: c.req.param('id'), customerId: c.get('user')?.id }, 'Error fetching user booking by ID');
      return ResponseHelper.serverError(c, 'Failed to fetch booking');
    }
  }

  // Engineer fields safe to show to anyone on a booking (no ID documents, bank or guarantor data)
  private static publicEngineer(e: any) {
    const keys = ['id', 'userId', 'name', 'fullName', 'image', 'phone', 'email', 'role', 'rating', 'completedJobs',
      'category', 'categoryId', 'categoryName', 'primarySpecialty', 'isOnline', 'location', 'reviews'];
    return Object.fromEntries(keys.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]));
  }

  // Helper to populate service and engineer details
  private static async populateBookingDetails(booking: any, db: any) {
    const servicesCollection = db.collection('services');
    const engineersCollection = db.collection('engineers');
    const reviewsCollection = db.collection('reviews');

    // Populate review details for this booking
    booking.review = await reviewsCollection.findOne({ bookingId: booking.id });

    // Populate service details
    if (booking.serviceIds?.length) {
      booking.services = await servicesCollection.find({ id: { $in: booking.serviceIds } }).toArray();
      booking.service = booking.services[0] || null;
    }

    // Populate category name on the service object
    if (booking.service?.categoryId) {
      const categoriesCollection = db.collection('categories');
      const category = await categoriesCollection.findOne({ id: booking.service.categoryId });
      if (category) {
        booking.service.category = { id: category.id, name: category.name };
        booking.service.categoryName = category.name;
      }
    }

    // Populate customer (user) details
    if (booking.customerId && !booking.user) {
      const usersCollection = db.collection('user');
      let customerUser = await usersCollection.findOne({ id: booking.customerId });
      if (!customerUser) customerUser = await usersCollection.findOne({ _id: booking.customerId as any });
      if (!customerUser) {
        try {
          customerUser = await usersCollection.findOne({ _id: new ObjectId(booking.customerId) });
        } catch (e) { }
      }
      if (customerUser) {
        booking.user = {
          id: customerUser.id || customerUser._id?.toString(),
          name: customerUser.name,
          email: customerUser.email,
          image: customerUser.image || null,
          phone: customerUser.phone || null,
        };
      }
    }

    // Populate engineer details if engineerId is present
    if (booking.engineerId) {
      const engineer = await engineersCollection.findOne({ id: booking.engineerId });
      if (engineer) {
        // Fetch the actual profile image from the user collection using robust lookup
        const usersCollection = db.collection('user');
        let engineerUser = await usersCollection.findOne({ id: engineer.userId });
        if (!engineerUser) {
          engineerUser = await usersCollection.findOne({ _id: engineer.userId });
        }
        if (!engineerUser) {
          try {
            engineerUser = await usersCollection.findOne({ _id: new ObjectId(engineer.userId) });
          } catch (e) { }
        }

        const reviewsCollection = db.collection('reviews');
        const reviews = await reviewsCollection
          .find({ engineerId: engineer.id })
          .sort({ createdAt: -1 })
          .limit(10)
          .toArray();
        booking.engineer = BookingController.publicEngineer({
          ...engineer,
          image: engineerUser?.image || engineer.image || '',
          reviews: reviews.map((r: any) => ({
            rating: r.rating,
            comment: r.comment,
            customerName: r.customerName,
            createdAt: r.createdAt,
          })),
        });
      } else {
        booking.engineer = null;
      }
    } else {
      booking.engineer = null;
    }

    // Handle engineerIds for backward compatibility or cases where multiple engineers could be assigned
    // For now, prioritize single engineerId if available for display purposes
    if (booking.engineerIds?.length > 0 && !booking.engineer) {
      const engineers = await engineersCollection
        .find({ id: { $in: booking.engineerIds } })
        .toArray();
      booking.engineers = engineers.map(BookingController.publicEngineer); // Keep engineers array for potential future use
      if (engineers.length > 0) {
        booking.engineer = booking.engineers[0]; // Assign the first engineer for display
      }
    } else if (!booking.engineerIds) {
      booking.engineers = [];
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
      await BookingController.populateBookingDetails(booking, db);

      // Populate customer details
      const usersCollection = db.collection('user');
      if (booking.customerId) {
        const customer = await usersCollection.findOne({ id: booking.customerId });
        booking.customer = customer ? {
          id: customer.id,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          image: customer.image,
        } : null;
      }

      // Populate service category name
      if (booking.service?.categoryId) {
        const categoriesCollection = db.collection('categories');
        const category = await categoriesCollection.findOne({ id: booking.service.categoryId });
        if (category) booking.service.categoryName = category.name;
      }

      logger.info({ bookingId }, 'Fetched booking by ID');

      return ResponseHelper.ok(c, { booking });
    } catch (error) {
      logger.error({ error, bookingId: c.req.param('id') }, 'Error fetching booking');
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

  // Get available engineers for booking (authenticated users)
  static async getAvailableEngineers(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.query('bookingId');

      if (!bookingId) {
        return ResponseHelper.badRequest(c, 'Booking ID is required');
      }

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const engineersCollection = db.collection('engineers');
      const reviewsCollection = db.collection('reviews');

      // Get booking details
      const booking = await bookingsCollection.findOne({ id: bookingId, customerId: user.id });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      const userLatitude = booking.location?.latitude || 0;
      const userLongitude = booking.location?.longitude || 0;
      const hasGPS = !!(userLatitude && userLongitude);

      // Find online engineers who have this service assigned
      // First get the service to find its categoryId
      const servicesCollection = db.collection('services');
      const categoriesCollection = db.collection('categories');
      const bookingServiceIds: string[] = booking.serviceIds || [];
      const firstService = bookingServiceIds.length
        ? await servicesCollection.findOne({ id: bookingServiceIds[0] })
        : null;
      const categoryId = firstService?.categoryId;

      // DEBUG: dump all engineers raw
      const allEngineersRaw = await engineersCollection.find({}).toArray();
      logger.info({
        total: allEngineersRaw.length,
        serviceIds: bookingServiceIds,
        categoryId,
        engineers: allEngineersRaw.map((e: any) => ({
          id: e.id,
          name: e.name,
          isActive: e.isActive,
          verificationStatus: e.verificationStatus,
          assignedServices: e.assignedServices,
          assignedCategories: e.assignedCategories,
          categoryId: e.categoryId,
          category: e.category,
        }))
      }, '🗄️ getAvailableEngineers — ALL engineers raw dump');

      // Find engineers assigned to this service OR this category
      const engineerQuery: any = {
        isActive: true,
        isVerified: true,
        verificationStatus: 'approved',
      };

      const allEngineers = await engineersCollection.find(engineerQuery).toArray();

      // Filter by category match — engineers use 'category' field (single ID), assignedServices, or assignedCategories
      const engineers = allEngineers.filter((eng: any) => {
        const services = eng.assignedServices || []
        const cats = eng.assignedCategories || []
        return bookingServiceIds.some((id: string) => services.includes(id)) ||
          (categoryId && cats.includes(categoryId)) ||
          (categoryId && eng.category === categoryId)
      })

      const MAX_DISTANCE_KM = 10;

      // Calculate distance, get reviews, resolve category name
      const engineersWithDetails = await Promise.all(
        engineers.map(async (engineer: any) => {
          const distance = hasGPS && engineer.location?.latitude && engineer.location?.longitude
            ? calculateDistance(userLatitude, userLongitude, engineer.location.latitude, engineer.location.longitude)
            : null;

          // Do not strictly filter out engineers further away, so the customer has full choices
          // They will still be sorted closest first!

          const reviews = await reviewsCollection
            .find({ engineerId: engineer.id })
            .sort({ createdAt: -1 })
            .limit(10)
            .toArray();

          // Resolve category name
          let categoryName = engineer.categoryName || null;
          if (!categoryName && engineer.categoryId) {
            const cat = await categoriesCollection.findOne({ id: engineer.categoryId });
            categoryName = cat?.name || null;
          }

          // Resolve assigned services details
          let assignedServicesDetail: any[] = [];
          if (engineer.assignedServices?.length) {
            const services = await servicesCollection.find({ id: { $in: engineer.assignedServices } }).toArray();
            assignedServicesDetail = services.map((s: any) => ({ id: s.id, name: s.name }));
          }

          return {
            id: engineer.id,
            name: engineer.name,
            image: engineer.image,
            isOnline: engineer.isOnline ?? false,
            rating: engineer.rating || 0,
            completedJobs: engineer.completedJobs || 0,
            categoryName,
            specialty: engineer.specialty || categoryName,
            aboutMe: engineer.aboutMe || null,
            assignedServices: engineer.assignedServices || [],
            assignedServicesDetail,
            distance: distance !== null ? parseFloat(distance.toFixed(2)) : null,
            location: {
              latitude: engineer.location?.latitude,
              longitude: engineer.location?.longitude,
              city: engineer.location?.city || null,
              state: engineer.location?.state || null,
              streetAddress: engineer.location?.streetAddress || null,
              nearestLandmark: engineer.location?.nearestLandmark || null,
            },
            reviews: reviews.map((review: any) => ({
              id: review.id,
              customerId: review.customerId,
              customerName: review.customerName,
              rating: review.rating,
              comment: review.comment,
              createdAt: review.createdAt,
            })),
          };
        })
      );

      // Remove nulls (filtered by distance) and sort closest first
      const filtered = engineersWithDetails
        .filter(Boolean)
        .sort((a: any, b: any) => {
          if (a.distance === null) return 1;
          if (b.distance === null) return -1;
          return a.distance - b.distance;
        });

      logger.info({
        bookingId,
        serviceIds: bookingServiceIds,
        categoryId,
        userLocation: { latitude: userLatitude, longitude: userLongitude },
        engineersFound: filtered.length
      }, 'Fetched available engineers');

      return ResponseHelper.ok(c, {
        engineers: filtered,
        count: filtered.length
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching available engineers');
      return ResponseHelper.serverError(c, 'Failed to fetch available engineers');
    }
  }

  // Select engineer for booking (authenticated users - customer)
  static async selectEngineer(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('id');
      const body = await c.req.json();
      const { engineerId } = body;

      if (!engineerId) {
        return ResponseHelper.badRequest(c, 'Engineer ID is required');
      }

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const engineersCollection = db.collection('engineers');

      // Get booking
      const booking = await bookingsCollection.findOne({ id: bookingId, customerId: user.id });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Check if booking is still pending or awaiting_engineer (allow re-selection)
      if (!['pending', 'awaiting_engineer'].includes(booking.status)) {
        return ResponseHelper.badRequest(c, 'Can only select engineer for pending bookings');
      }

      // Verify engineer exists (no online/service restriction — allow selecting any active engineer)
      const engineer = await engineersCollection.findOne({ id: engineerId, isActive: true });

      if (!engineer) {
        return ResponseHelper.notFound(c, 'Engineer not found');
      }

      // Get engineer's user account for email — use robust lookup (id field, _id string, or ObjectId)
      const usersCollection = db.collection('user');
      let engineerUser = await usersCollection.findOne({ id: engineer.userId });
      if (!engineerUser) {
        engineerUser = await usersCollection.findOne({ _id: engineer.userId as any });
      }
      if (!engineerUser) {
        try {
          const { ObjectId } = await import('mongodb');
          engineerUser = await usersCollection.findOne({ _id: new ObjectId(engineer.userId) });
        } catch (e) { /* not a valid ObjectId */ }
      }

      logger.info({ engineerId, userId: engineer.userId, foundUser: !!engineerUser, email: engineerUser?.email }, 'Engineer user lookup for email notification');

      // Get service name for notifications
      const servicesCollection = db.collection('services');
      const service = booking.serviceIds?.length
        ? await servicesCollection.findOne({ id: booking.serviceIds[0] })
        : null;

      // If re-selecting (booking already had an engineer), clean up old chat, messages and notifications
      if (booking.engineerId && booking.engineerId !== engineerId) {
        const chatsCollection = db.collection('chats');
        const messagesCollection = db.collection('messages');
        const notificationsCollection = db.collection('notifications');

        // Delete old chat and its messages for this booking
        const oldChat = await chatsCollection.findOne({ bookingId });
        if (oldChat) {
          await messagesCollection.deleteMany({ chatId: oldChat.id });
          await chatsCollection.deleteOne({ id: oldChat.id });
          logger.info({ bookingId, oldEngineerId: booking.engineerId }, 'Cleaned up old chat on re-selection');
        }

        // Delete booking_request notifications sent to the old engineer
        const oldEngineer = await engineersCollection.findOne({ id: booking.engineerId });
        if (oldEngineer) {
          await notificationsCollection.deleteMany({
            userId: oldEngineer.userId,
            relatedId: bookingId,
            type: 'booking_request',
          });
          logger.info({ bookingId, oldEngineerId: booking.engineerId }, 'Cleaned up old notifications on re-selection');
        }
      }

      // Update booking with selected engineer - status becomes awaiting_engineer
      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            engineerId: engineerId,
            status: 'awaiting_engineer',
            updatedAt: new Date(),
          },
        }
      );

      // Create or reuse chat between customer and engineer
      const chatsCollection = db.collection('chats');
      const messagesCollection = db.collection('messages');

      // Check if a chat already exists for this booking or between this customer and engineer
      const existingChat = await chatsCollection.findOne({
        $or: [
          { bookingId: bookingId },
          { customerId: user.id, workerId: engineerId }
        ]
      });
      let chat: any = existingChat;

      if (!existingChat) {
        const newChatDoc = {
          id: crypto.randomUUID(),
          bookingId: bookingId,
          customerId: user.id,
          workerId: engineerId,
          participants: [user.id, engineerId],
          createdAt: new Date(),
          lastMessageAt: new Date(),
        };
        await chatsCollection.insertOne(newChatDoc);
        chat = newChatDoc;

        // Create initial message only for new chats
        let distance = 0;
        if (engineer.location?.latitude && engineer.location?.longitude && booking.location?.latitude && booking.location?.longitude) {
          distance = calculateDistance(
            engineer.location.latitude,
            engineer.location.longitude,
            booking.location.latitude,
            booking.location.longitude
          );
        }

        const initialMessage = {
          id: crypto.randomUUID(),
          chatId: chat.id,
          senderId: user.id,
          senderName: user.name,
          message: `${booking.issueDetails}\n\n📍 ${distance > 0 ? `${distance.toFixed(1)} km away · ` : ''}${booking.location.city}, ${booking.location.state}`,
          mediaType: 'text',
          isRead: false,
          createdAt: new Date(),
        };
        await messagesCollection.insertOne(initialMessage);
      } else {
        // Update bookingId and workerId in case engineer or booking changed
        await chatsCollection.updateOne(
          { id: existingChat.id },
          {
            $set: {
              bookingId: bookingId,
              workerId: engineerId,
              participants: [user.id, engineerId],
              lastMessageAt: new Date()
            }
          }
        );
        chat = {
          ...existingChat,
          bookingId: bookingId,
          workerId: engineerId,
          participants: [user.id, engineerId],
          lastMessageAt: new Date()
        };
      }

      const newChat = chat;

      const updatedBooking = await bookingsCollection.findOne({ id: bookingId });

      logger.info({ bookingId, engineerId, chatId: newChat.id }, 'Engineer selected, chat created with initial message');

      // Notify engineer of new booking request
      await NotificationController.createNotification({
        userId: engineer.userId,
        type: 'booking_request',
        title: 'New Booking Request',
        message: `You have a new booking request for ${booking.service?.name || 'a service'} in ${booking.location?.city || 'your area'}.`,
        relatedId: bookingId,
        relatedType: 'booking',
        actionUrl: `/bookings/${bookingId}`,
      });

      // Send email to engineer
      if (engineerUser?.email) {
        const onlineStatus = engineer.isOnline ? '' : '<p style="color:#f59e0b;font-size:13px;">⚠️ You were offline when selected. Please log in and respond promptly.</p>'
        await sendEmail({
          to: engineerUser.email,
          subject: `New Booking Request — ${service?.name || 'Service'}`,
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
              <h2 style="color:#1d4ed8">New Booking Request</h2>
              ${onlineStatus}
              <p>Hi <strong>${escapeHtml(engineer.name)}</strong>,</p>
              <p>A customer has selected you for a service booking.</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0">
                <tr><td style="padding:8px;color:#6b7280;font-size:13px">Service</td><td style="padding:8px;font-weight:600">${escapeHtml(service?.name || 'N/A')}</td></tr>
                <tr style="background:#f9fafb"><td style="padding:8px;color:#6b7280;font-size:13px">Customer</td><td style="padding:8px;font-weight:600">${escapeHtml(user.name)}</td></tr>
                <tr><td style="padding:8px;color:#6b7280;font-size:13px">Location</td><td style="padding:8px;font-weight:600">${escapeHtml(booking.location?.city)}, ${escapeHtml(booking.location?.state)}</td></tr>
                <tr style="background:#f9fafb"><td style="padding:8px;color:#6b7280;font-size:13px">Scheduled</td><td style="padding:8px;font-weight:600">${escapeHtml(booking.scheduledDate || 'ASAP')} ${escapeHtml(booking.scheduledTime || '')}</td></tr>
                <tr><td style="padding:8px;color:#6b7280;font-size:13px">Issue</td><td style="padding:8px">${escapeHtml(booking.issueDetails)}</td></tr>
              </table>
              <a href="${process.env.FRONTEND_URL}/messages?tab=Request" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">View Booking Request</a>
            </div>
          `,
        });
      }

      // Send confirmation email to customer
      if (user.email) {
        await sendEmail({
          to: user.email,
          subject: `Pro Partner Selected — ${service?.name || 'Service'}`,
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px">
              <h2 style="color:#1d4ed8">Pro Partner Assigned</h2>
              <p>Hi <strong>${escapeHtml(user.name)}</strong>,</p>
              <p>Your booking request has been sent to <strong>${escapeHtml(engineer.name)}</strong>.</p>
              <table style="width:100%;border-collapse:collapse;margin:16px 0">
                <tr><td style="padding:8px;color:#6b7280;font-size:13px">Service</td><td style="padding:8px;font-weight:600">${escapeHtml(service?.name || 'N/A')}</td></tr>
                <tr style="background:#f9fafb"><td style="padding:8px;color:#6b7280;font-size:13px">Professional</td><td style="padding:8px;font-weight:600">${escapeHtml(engineer.name)}</td></tr>
                <tr><td style="padding:8px;color:#6b7280;font-size:13px">Location</td><td style="padding:8px;font-weight:600">${escapeHtml(booking.location?.city)}, ${escapeHtml(booking.location?.state)}</td></tr>
                <tr style="background:#f9fafb"><td style="padding:8px;color:#6b7280;font-size:13px">Scheduled</td><td style="padding:8px;font-weight:600">${escapeHtml(booking.scheduledDate || 'ASAP')} ${escapeHtml(booking.scheduledTime || '')}</td></tr>
              </table>
              <a href="${process.env.FRONTEND_URL}/bookings/${escapeHtml(bookingId)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Track Booking</a>
            </div>
          `,
        });
      }

      return ResponseHelper.ok(c, {
        booking: updatedBooking,
        chat: newChat
      }, 'Booking request sent to engineer');
    } catch (error) {
      logger.error({ error }, 'Error selecting engineer');
      return ResponseHelper.serverError(c, 'Failed to select engineer');
    }
  }

  // Engineer accepts booking (authenticated engineer)
  static async acceptBooking(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('id');

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const engineersCollection = db.collection('engineers');

      // Verify user is an engineer
      const engineer = await engineersCollection.findOne({ userId: user.id, isActive: true });
      if (!engineer) {
        return ResponseHelper.forbidden(c, 'Only engineers can accept bookings');
      }

      // Get booking
      const booking = await bookingsCollection.findOne({
        id: bookingId,
        engineerId: engineer.id
      });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found or not assigned to you');
      }

      // Check if booking is awaiting engineer response
      if (booking.status !== 'awaiting_engineer') {
        return ResponseHelper.badRequest(c, 'Booking is not awaiting engineer response');
      }

      // Update booking status to confirmed
      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            status: 'confirmed',
            updatedAt: new Date(),
          },
        }
      );

      // Distribute emergency fee if this is an emergency booking
      if (booking.priority === 'emergency' && booking.emergencyFeePaid) {
        const walletsCollection = db.collection('wallets');
        const transactionsCollection = db.collection('transactions');

        const EMERGENCY_FEE = booking.emergencyFee || 10000;
        const PLATFORM_FEE_PERCENTAGE = 0.20;

        const platformFee = EMERGENCY_FEE * PLATFORM_FEE_PERCENTAGE; // 20% = ₦2,000
        const engineerPayout = EMERGENCY_FEE - platformFee; // 80% = ₦8,000

        // Credit engineer wallet
        await walletsCollection.updateOne(
          { userId: engineer.userId },
          {
            $inc: { balance: engineerPayout },
            $set: { updatedAt: new Date() },
          }
        );

        // Create transaction for engineer
        const engineerTransaction = {
          id: crypto.randomUUID(),
          userId: engineer.userId,
          type: 'emergency_fee_payout',
          amount: engineerPayout,
          status: 'completed',
          description: `Emergency response fee for booking #${booking.id.slice(0, 8)}`,
          metadata: {
            bookingId,
            emergencyFee: EMERGENCY_FEE,
            platformFee,
            engineerPayout,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await transactionsCollection.insertOne(engineerTransaction);

        logger.info(
          {
            bookingId,
            engineerId: engineer.id,
            emergencyFee: EMERGENCY_FEE,
            platformFee,
            engineerPayout
          },
          'Emergency fee distributed to engineer'
        );
      }

      // Create or reuse chat between customer and engineer
      const chatsCollection = db.collection('chats');

      let chat: any = await chatsCollection.findOne({
        $or: [
          { bookingId: bookingId },
          { customerId: booking.customerId, workerId: engineer.id }
        ]
      });

      if (!chat) {
        const newChat = {
          id: crypto.randomUUID(),
          bookingId: bookingId,
          customerId: booking.customerId,
          workerId: engineer.id,
          participants: [booking.customerId, engineer.id],
          createdAt: new Date(),
          lastMessageAt: new Date(),
        };

        await chatsCollection.insertOne(newChat);
        chat = newChat;
      } else {
        // Update bookingId if it changed to link with this accepted booking
        if (chat.bookingId !== bookingId) {
          await chatsCollection.updateOne(
            { id: chat.id },
            { $set: { bookingId: bookingId, lastMessageAt: new Date() } }
          );
          chat.bookingId = bookingId;
          chat.lastMessageAt = new Date();
        }
      }

      const updatedBooking = await bookingsCollection.findOne({ id: bookingId });

      logger.info({ bookingId, engineerId: engineer.id, chatId: chat.id }, 'Booking accepted by engineer, chat retrieved/created');

      // Notify customer that engineer accepted
      await NotificationController.createNotification({
        userId: booking.customerId,
        type: 'booking_accepted',
        title: 'Pro Partner Accepted Your Booking',
        message: `${engineer.name} has accepted your booking and is on the way.`,
        relatedId: bookingId,
        relatedType: 'booking',
        actionUrl: `/bookings/${bookingId}`,
      });

      return ResponseHelper.ok(c, {
        booking: updatedBooking,
        chat: chat
      }, 'Booking accepted successfully');
    } catch (error) {
      logger.error({ error }, 'Error accepting booking');
      return ResponseHelper.serverError(c, 'Failed to accept booking');
    }
  }

  // Engineer rejects booking (authenticated engineer)
  static async rejectBooking(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('id');
      const body = await c.req.json();
      const { reason } = body;

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const engineersCollection = db.collection('engineers');

      // Verify user is an engineer
      const engineer = await engineersCollection.findOne({ userId: user.id, isActive: true });
      if (!engineer) {
        return ResponseHelper.forbidden(c, 'Only engineers can reject bookings');
      }

      // Get booking
      const booking = await bookingsCollection.findOne({
        id: bookingId,
        engineerId: engineer.id
      });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found or not assigned to you');
      }

      // Check if booking is awaiting engineer response
      if (booking.status !== 'awaiting_engineer') {
        return ResponseHelper.badRequest(c, 'Booking is not awaiting engineer response');
      }

      // Update booking - remove engineer and set back to pending
      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            engineerId: null,
            status: 'pending',
            rejectionReason: reason || 'Engineer declined the booking',
            updatedAt: new Date(),
          },
        }
      );

      const updatedBooking = await bookingsCollection.findOne({ id: bookingId });

      logger.info({ bookingId, engineerId: engineer.id, reason }, 'Booking rejected by engineer');

      // Notify customer that engineer rejected
      await NotificationController.createNotification({
        userId: booking.customerId,
        type: 'booking_rejected',
        title: 'Pro Partner Declined Your Booking',
        message: `Your booking was declined. Please select another Pro Partner.`,
        relatedId: bookingId,
        relatedType: 'booking',
        actionUrl: `/bookings/${bookingId}`,
      });

      return ResponseHelper.ok(c, {
        booking: updatedBooking
      }, 'Booking rejected. Customer can select another engineer.');
    } catch (error) {
      logger.error({ error }, 'Error rejecting booking');
      return ResponseHelper.serverError(c, 'Failed to reject booking');
    }
  }

  // Get engineer's bookings (authenticated engineer)
  static async getEngineerBookings(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const status = c.req.query('status');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');
      const bookingsCollection = db.collection('bookings');

      // Verify user is an engineer
      const engineer = await engineersCollection.findOne({ userId: user.id, isActive: true });
      if (!engineer) {
        return ResponseHelper.forbidden(c, 'Only engineers can view engineer bookings');
      }

      const filter: any = { engineerId: engineer.id };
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
        booking.services = booking.serviceIds?.length
          ? await servicesCollection.find({ id: { $in: booking.serviceIds } }).toArray()
          : [];
        booking.service = booking.services[0] || null;
      }

      logger.info({ engineerId: engineer.id, count: bookings.length }, 'Fetched engineer bookings');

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
      logger.error({ error }, 'Error fetching engineer bookings');
      return ResponseHelper.serverError(c, 'Failed to fetch bookings');
    }
  }

  // Create review for completed booking (authenticated users)
  static async createReview(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('id');
      const body = await c.req.json();
      const { rating, comment } = body;

      const validationError = ResponseHelper.validateRequired(
        { rating, comment },
        ['rating', 'comment']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate rating
      if (rating < 1 || rating > 5) {
        return ResponseHelper.badRequest(c, 'Rating must be between 1 and 5');
      }

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const reviewsCollection = db.collection('reviews');
      const engineersCollection = db.collection('engineers');

      // Get booking
      const booking = await bookingsCollection.findOne({ id: bookingId, customerId: user.id });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Check if booking is completed
      if (booking.status !== 'completed') {
        return ResponseHelper.badRequest(c, 'Can only review completed bookings');
      }

      // Check if engineer was assigned
      if (!booking.engineerId) {
        return ResponseHelper.badRequest(c, 'No engineer was assigned to this booking');
      }

      // Check if review already exists
      const existingReview = await reviewsCollection.findOne({ bookingId });
      if (existingReview) {
        return ResponseHelper.conflict(c, 'Review already exists for this booking');
      }

      // Create review
      const newReview = {
        id: crypto.randomUUID(),
        bookingId,
        engineerId: booking.engineerId,
        customerId: user.id,
        customerName: user.name,
        rating,
        comment,
        createdAt: new Date(),
      };

      await reviewsCollection.insertOne(newReview);

      // Update engineer's rating and completed jobs
      const engineerReviews = await reviewsCollection
        .find({ engineerId: booking.engineerId })
        .toArray();

      const totalRating = engineerReviews.reduce((sum: number, review: any) => sum + review.rating, 0);
      const averageRating = totalRating / engineerReviews.length;

      await engineersCollection.updateOne(
        { id: booking.engineerId },
        {
          $set: {
            rating: parseFloat(averageRating.toFixed(1)),
            completedJobs: engineerReviews.length,
          },
        }
      );

      logger.info({ bookingId, engineerId: booking.engineerId, rating }, 'Review created');

      return ResponseHelper.created(c, { review: newReview }, 'Review created successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating review');
      return ResponseHelper.serverError(c, 'Failed to create review');
    }
  }

  static async getEngineerLocation(c: Context) {
    try {
      const user = c.get('user');
      const bookingId = c.req.param('id');
      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const engineersCollection = db.collection('engineers');

      const booking = await bookingsCollection.findOne({ id: bookingId });
      if (!booking) return ResponseHelper.notFound(c, 'Booking not found');

      // Only the booking's customer or the assigned engineer can poll location
      if (booking.customerId !== user.id && booking.engineerId !== user.id) {
        return ResponseHelper.forbidden(c, 'Access denied');
      }

      if (!booking.engineerId) {
        return ResponseHelper.notFound(c, 'No engineer assigned yet');
      }

      const engineer = await engineersCollection.findOne({ id: booking.engineerId });
      if (!engineer) return ResponseHelper.notFound(c, 'Engineer not found');

      const location = engineer.location || {};
      return ResponseHelper.ok(c, {
        engineerId: engineer.id,
        latitude: location.latitude ?? null,
        longitude: location.longitude ?? null,
        lastActiveAt: engineer.lastActiveAt ?? null,
      }, 'Engineer location fetched');
    } catch (error) {
      logger.error({ error }, 'Error fetching engineer location');
      return ResponseHelper.serverError(c, 'Failed to fetch engineer location');
    }
  }
}

// Helper function to calculate distance between two GPS coordinates (Haversine formula)
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Radius of the Earth in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return distance;
}

function toRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}