import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class EngineerVerificationController {
  // Complete engineer verification/profile (authenticated engineer)
  static async completeProfile(c: Context) {
    try {
      const user = c.get('user');
      
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const {
        // Professional profile
        primarySpecialty,
        category,
        yearsOfExperience,
        idType,
        idNumber,
        idDocument,
        // Location
        location,
        // Payment setup
        bankDetails,
      } = body;

      // Validate required fields
      const requiredFields = [
        'primarySpecialty',
        'category',
        'yearsOfExperience',
        'idType',
        'idNumber',
        'idDocument',
        'location',
        'bankDetails',
      ];

      const validationError = ResponseHelper.validateRequired(body, requiredFields);
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate location fields
      if (!location.state || !location.city || !location.streetAddress || !location.nearestLandmark) {
        return ResponseHelper.badRequest(
          c,
          'Location must include state, city, streetAddress, and nearestLandmark'
        );
      }

      // Validate GPS coordinates if provided
      if (location.latitude !== undefined && location.longitude !== undefined) {
        if (typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
          return ResponseHelper.badRequest(c, 'GPS coordinates must be numbers');
        }
      }

      // Validate bank details
      if (!bankDetails.accountName || !bankDetails.bankName || !bankDetails.accountNumber) {
        return ResponseHelper.badRequest(
          c,
          'Bank details must include accountName, bankName, and accountNumber'
        );
      }

      // Validate years of experience
      const validExperience = ['1-3', '4-7', '8-12', '13+'];
      if (!validExperience.includes(yearsOfExperience)) {
        return ResponseHelper.badRequest(c, 'Years of experience must be one of: 1-3, 4-7, 8-12, 13+');
      }

      // Validate ID type
      const validIdTypes = ['NIN', 'BVN', 'Passport', 'Driver License'];
      if (!validIdTypes.includes(idType)) {
        return ResponseHelper.badRequest(
          c,
          'ID type must be one of: NIN, BVN, Passport, Driver License'
        );
      }

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Check if engineer profile already exists
      const existingEngineer = await engineersCollection.findOne({ userId: user.id });

      if (existingEngineer) {
        // Update existing engineer profile
        await engineersCollection.updateOne(
          { userId: user.id },
          {
            $set: {
              primarySpecialty,
              category,
              yearsOfExperience,
              idType,
              idNumber,
              idDocument,
              location: {
                state: location.state,
                city: location.city,
                streetAddress: location.streetAddress,
                nearestLandmark: location.nearestLandmark,
                latitude: location.latitude || null,
                longitude: location.longitude || null,
              },
              bankDetails: {
                accountName: bankDetails.accountName,
                bankName: bankDetails.bankName,
                accountNumber: bankDetails.accountNumber,
              },
              isVerified: false, // Admin needs to verify
              verificationStatus: 'pending',
              updatedAt: new Date(),
            },
          }
        );

        const updatedEngineer = await engineersCollection.findOne({ userId: user.id });

        logger.info({ userId: user.id, engineerId: existingEngineer.id }, 'Engineer profile updated');

        return ResponseHelper.ok(
          c,
          { engineer: updatedEngineer },
          'Profile updated successfully. Awaiting admin verification.'
        );
      } else {
        // Create new engineer profile
        const newEngineer = {
          id: crypto.randomUUID(),
          userId: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone || null,
          image: user.image || null,
          primarySpecialty,
          category,
          yearsOfExperience,
          idType,
          idNumber,
          idDocument,
          location: {
            state: location.state,
            city: location.city,
            streetAddress: location.streetAddress,
            nearestLandmark: location.nearestLandmark,
            latitude: location.latitude || null,
            longitude: location.longitude || null,
          },
          bankDetails: {
            accountName: bankDetails.accountName,
            bankName: bankDetails.bankName,
            accountNumber: bankDetails.accountNumber,
          },
          assignedServices: [], // Admin will assign services
          rating: 0,
          completedJobs: 0,
          isOnline: false,
          isActive: false, // Admin needs to activate
          isVerified: false, // Admin needs to verify
          verificationStatus: 'pending',
          lastActiveAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await engineersCollection.insertOne(newEngineer);

        logger.info({ userId: user.id, engineerId: newEngineer.id }, 'Engineer profile created');

        return ResponseHelper.created(
          c,
          { engineer: newEngineer },
          'Profile submitted successfully. Awaiting admin verification.'
        );
      }
    } catch (error) {
      logger.error({ error }, 'Error completing engineer profile');
      return ResponseHelper.serverError(c, 'Failed to complete profile');
    }
  }

  // Get engineer profile (authenticated engineer)
  static async getProfile(c: Context) {
    try {
      const user = c.get('user');
      
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const engineer = await engineersCollection.findOne({ userId: user.id });

      if (!engineer) {
        return ResponseHelper.notFound(c, 'Engineer profile not found. Please complete your profile.');
      }

      logger.info({ userId: user.id, engineerId: engineer.id }, 'Fetched engineer profile');

      return ResponseHelper.ok(c, { engineer });
    } catch (error) {
      logger.error({ error }, 'Error fetching engineer profile');
      return ResponseHelper.serverError(c, 'Failed to fetch profile');
    }
  }

  // Get engineer's bookings (authenticated engineer)
  static async getMyBookings(c: Context) {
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
        const service = await servicesCollection.findOne({ id: booking.serviceId });
        booking.service = service;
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

  // Admin: Verify engineer
  static async verifyEngineer(c: Context) {
    try {
      const engineerId = c.req.param('id');
      const body = await c.req.json();
      const { isVerified, verificationStatus, assignedServices } = body;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const engineer = await engineersCollection.findOne({ id: engineerId });
      if (!engineer) {
        return ResponseHelper.notFound(c, 'Engineer not found');
      }

      // Validate assigned services if provided
      if (assignedServices && assignedServices.length > 0) {
        const servicesCollection = db.collection('services');
        const services = await servicesCollection
          .find({ id: { $in: assignedServices } })
          .toArray();

        if (services.length !== assignedServices.length) {
          return ResponseHelper.notFound(c, 'One or more assigned services not found');
        }
      }

      const updateData: any = {
        updatedAt: new Date(),
      };

      if (isVerified !== undefined) {
        updateData.isVerified = isVerified;
        updateData.isActive = isVerified; // Activate when verified
      }

      if (verificationStatus !== undefined) {
        const validStatuses = ['pending', 'approved', 'rejected'];
        if (!validStatuses.includes(verificationStatus)) {
          return ResponseHelper.badRequest(c, 'Verification status must be: pending, approved, or rejected');
        }
        updateData.verificationStatus = verificationStatus;
      }

      if (assignedServices !== undefined) {
        updateData.assignedServices = assignedServices;
      }

      await engineersCollection.updateOne(
        { id: engineerId },
        { $set: updateData }
      );

      const updatedEngineer = await engineersCollection.findOne({ id: engineerId });

      logger.info({ engineerId, updates: Object.keys(updateData) }, 'Engineer verification updated');

      return ResponseHelper.ok(c, { engineer: updatedEngineer }, 'Engineer verification updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error verifying engineer');
      return ResponseHelper.serverError(c, 'Failed to verify engineer');
    }
  }

  // Admin: Get all pending verifications
  static async getPendingVerifications(c: Context) {
    try {
      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const [engineers, total] = await Promise.all([
        engineersCollection
          .find({ verificationStatus: 'pending' })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        engineersCollection.countDocuments({ verificationStatus: 'pending' }),
      ]);

      logger.info({ page, limit, total }, 'Fetched pending engineer verifications');

      return ResponseHelper.paginated(
        c,
        engineers,
        {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        }
      );
    } catch (error) {
      logger.error({ error }, 'Error fetching pending verifications');
      return ResponseHelper.serverError(c, 'Failed to fetch pending verifications');
    }
  }
}
