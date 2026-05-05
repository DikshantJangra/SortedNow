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
        priority = 'standard',
        issueDetails,
        photos = [],
        location,
      } = body;

      // Validate required fields based on priority
      let requiredFields = ['serviceId', 'issueDetails', 'location'];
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

      // Verify service exists and is active
      const service = await servicesCollection.findOne({ id: serviceId, isActive: true });
      if (!service) {
        return ResponseHelper.notFound(c, 'Service not found or inactive');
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
        serviceId,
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
        totalPrice: service.price,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await bookingsCollection.insertOne(newBooking);

      logger.info({ bookingId: newBooking.id, customerId: user.id, serviceId, priority }, 'Booking created');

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

  // Get available engineers for booking (authenticated users)
  static async getAvailableEngineers(c: Context) {
    try {
      const user = c.get('user');
      
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const serviceId = c.req.query('serviceId');
      const latitude = parseFloat(c.req.query('latitude') || '0');
      const longitude = parseFloat(c.req.query('longitude') || '0');

      if (!serviceId) {
        return ResponseHelper.badRequest(c, 'Service ID is required');
      }

      if (!latitude || !longitude) {
        return ResponseHelper.badRequest(c, 'GPS coordinates (latitude, longitude) are required');
      }

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Find online engineers who have this service assigned
      const engineers = await engineersCollection
        .find({
          isOnline: true,
          isActive: true,
          assignedServices: { $in: [serviceId] },
          'location.latitude': { $ne: null },
          'location.longitude': { $ne: null },
        })
        .toArray();

      // Calculate distance for each engineer and add it to the response
      const engineersWithDistance = engineers.map((engineer: any) => {
        const distance = calculateDistance(
          latitude,
          longitude,
          engineer.location.latitude,
          engineer.location.longitude
        );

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
        };
      });

      // Sort by distance (closest first)
      engineersWithDistance.sort((a, b) => a.distance - b.distance);

      logger.info({ 
        serviceId, 
        userLocation: { latitude, longitude },
        engineersFound: engineersWithDistance.length 
      }, 'Fetched available engineers');

      return ResponseHelper.ok(c, { 
        engineers: engineersWithDistance,
        count: engineersWithDistance.length 
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching available engineers');
      return ResponseHelper.serverError(c, 'Failed to fetch available engineers');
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