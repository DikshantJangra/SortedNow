import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { PaystackIdentityService } from '../lib/paystack-identity.js';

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

      // Verify bank account with Paystack
      let bankVerificationResult: any = null;
      let bankVerificationStatus = 'pending';

      logger.info({ accountNumber: bankDetails.accountNumber.substring(0, 3) + '***', userId: user.id }, 'Starting bank account verification');

      // Get database connection early for potential user name update
      const db = await getDB();

      try {
        // Get bank code from bank name (you may need to map bank names to codes)
        // For now, we'll need the bankCode to be provided or we fetch from Paystack banks list
        const banks = await PaystackIdentityService.getBanks();
        const bank = banks.find(b =>
          b.name.toLowerCase().includes(bankDetails.bankName.toLowerCase()) ||
          bankDetails.bankName.toLowerCase().includes(b.name.toLowerCase())
        );

        if (!bank) {
          return ResponseHelper.badRequest(
            c,
            `Bank "${bankDetails.bankName}" not found. Please provide a valid Nigerian bank name.`
          );
        }

        bankVerificationResult = await PaystackIdentityService.verifyBankAccount(
          bankDetails.accountNumber,
          bank.code
        );

        if (bankVerificationResult.status) {
          const verifiedAccountName = bankVerificationResult.data?.account_name;

          // Check if account name matches user name (fuzzy match)
          const userNameLower = user.name.toLowerCase().replace(/\s+/g, '');
          const accountNameLower = verifiedAccountName.toLowerCase().replace(/\s+/g, '');

          if (userNameLower.includes(accountNameLower) || accountNameLower.includes(userNameLower)) {
            bankVerificationStatus = 'verified';
            logger.info({
              accountNumber: bankDetails.accountNumber.substring(0, 3) + '***',
              accountName: verifiedAccountName,
              userId: user.id
            }, 'Bank account verified successfully');
          } else {
            // If names don't match, update user's profile name with verified account name
            bankVerificationStatus = 'verified';
            logger.info({
              oldName: user.name,
              newName: verifiedAccountName,
              userId: user.id
            }, 'Updating user profile name to match verified bank account name');

            // Update user's name in database
            const usersCollection = db.collection('user');
            await usersCollection.updateOne(
              { id: user.id },
              { $set: { name: verifiedAccountName, updatedAt: new Date() } }
            );

            // Update user object in context
            user.name = verifiedAccountName;
          }
        } else {
          bankVerificationStatus = 'failed';
          logger.warn({
            accountNumber: bankDetails.accountNumber.substring(0, 3) + '***',
            message: bankVerificationResult.message,
            userId: user.id
          }, 'Bank account verification failed');

          // Check if it's a test mode limit error
          const isTestLimitError = bankVerificationResult.message?.includes('Test mode daily limit') ||
            bankVerificationResult.message?.includes('test bank codes');

          if (isTestLimitError) {
            return ResponseHelper.badRequest(
              c,
              `Test mode limit reached. For testing, use bank code "001" (Test Bank) with any 10-digit account number. Or upgrade to live mode for unlimited verifications.`
            );
          }

          return ResponseHelper.badRequest(
            c,
            `Bank account verification failed: ${bankVerificationResult.message}. Please check your account number and try again.`
          );
        }
      } catch (error: any) {
        logger.error({ error, userId: user.id }, 'Bank account verification error');
        return ResponseHelper.serverError(c, 'Failed to verify bank account. Please try again.');
      }

      // Validate years of experience
      const validExperience = ['1-3', '4-7', '8-12', '13+'];
      if (!validExperience.includes(yearsOfExperience)) {
        return ResponseHelper.badRequest(c, 'Years of experience must be one of: 1-3, 4-7, 8-12, 13+');
      }

      // Validate ID type
      const isProduction = process.env.NODE_ENV === 'production';
      const validIdTypes = isProduction
        ? ['BVN'] // Production: only BVN
        : ['NIN', 'BVN', 'Passport']; // Development/Test: NIN, BVN, and Passport

      if (!validIdTypes.includes(idType)) {
        const allowedTypes = validIdTypes.join(', ');
        return ResponseHelper.badRequest(
          c,
          `ID type must be one of: ${allowedTypes}. ${isProduction && (idType === 'Passport' || idType === 'NIN') ? 'NIN and Passport verification are only available in development/test mode.' : ''}`
        );
      }

      // Verify ID with Paystack Identity (for NIN and BVN only)
      let idVerificationResult: any = null;
      let idVerificationStatus = 'pending'; // pending, verified, failed, manual_review

      if ((idType === 'Passport' || idType === 'NIN') && !isProduction) {
        // Development/Test mode: Auto-verify Passport and NIN for testing purposes
        idVerificationStatus = 'verified';
        idVerificationResult = {
          status: true,
          message: `${idType} verified (test mode)`,
          data: {
            id_number: idNumber,
            id_type: idType,
            verified: true,
          },
        };
        logger.info({ idType, userId: user.id }, `${idType} auto-verified in development/test mode`);
      } else if (idType === 'BVN') {
        logger.info({ idType, userId: user.id }, 'Starting BVN verification with Paystack');

        // Extract first and last name from user.name
        const nameParts = user.name.split(' ');
        const firstName = nameParts[0];
        const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

        try {
          // BVN verification requires bank account details
          // Get bank code from bank name
          const banks = await PaystackIdentityService.getBanks();
          const bank = banks.find(b =>
            b.name.toLowerCase().includes(bankDetails.bankName.toLowerCase()) ||
            bankDetails.bankName.toLowerCase().includes(b.name.toLowerCase())
          );

          if (!bank) {
            return ResponseHelper.badRequest(
              c,
              `Bank "${bankDetails.bankName}" not found for BVN verification. Please provide a valid Nigerian bank name.`
            );
          }

          idVerificationResult = await PaystackIdentityService.verifyBVN(
            idNumber,
            firstName,
            lastName,
            bankDetails.accountNumber,
            bank.code
          );

          if (idVerificationResult.status) {
            idVerificationStatus = 'verified';
            logger.info({ idType, userId: user.id }, 'BVN verification successful');
          } else {
            idVerificationStatus = 'failed';
            logger.warn({ idType, userId: user.id, message: idVerificationResult.message }, 'BVN verification failed');

            // Return error if verification fails
            return ResponseHelper.badRequest(
              c,
              `BVN verification failed: ${idVerificationResult.message}. Please check your BVN and try again.`
            );
          }
        } catch (error: any) {
          logger.error({ error, idType, userId: user.id }, 'BVN verification error');
          idVerificationStatus = 'manual_review';
          // Continue with manual review instead of failing
        }
      }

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
              idVerification: {
                status: idVerificationStatus,
                verifiedAt: idVerificationStatus === 'verified' ? new Date() : null,
                verificationData: idVerificationResult?.data || null,
                verificationMessage: idVerificationResult?.message || null,
              },
              location: {
                state: location.state,
                city: location.city,
                streetAddress: location.streetAddress,
                nearestLandmark: location.nearestLandmark,
                latitude: location.latitude || null,
                longitude: location.longitude || null,
              },
              bankDetails: {
                accountName: bankVerificationResult.data?.account_name || bankDetails.accountName,
                bankName: bankDetails.bankName,
                accountNumber: bankDetails.accountNumber,
                bankCode: bankVerificationResult.data?.bank_code || null,
                verified: bankVerificationStatus === 'verified',
                verifiedAt: bankVerificationStatus === 'verified' ? new Date() : null,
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
          idVerificationStatus === 'verified'
            ? 'Profile updated and ID verified successfully. Awaiting admin approval.'
            : 'Profile updated successfully. Awaiting admin verification.'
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
          idVerification: {
            status: idVerificationStatus,
            verifiedAt: idVerificationStatus === 'verified' ? new Date() : null,
            verificationData: idVerificationResult?.data || null,
            verificationMessage: idVerificationResult?.message || null,
          },
          location: {
            state: location.state,
            city: location.city,
            streetAddress: location.streetAddress,
            nearestLandmark: location.nearestLandmark,
            latitude: location.latitude || null,
            longitude: location.longitude || null,
          },
          bankDetails: {
            accountName: bankVerificationResult.data?.account_name || bankDetails.accountName,
            bankName: bankDetails.bankName,
            accountNumber: bankDetails.accountNumber,
            bankCode: bankVerificationResult.data?.bank_code || null,
            verified: bankVerificationStatus === 'verified',
            verifiedAt: bankVerificationStatus === 'verified' ? new Date() : null,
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
          idVerificationStatus === 'verified'
            ? 'Profile submitted and ID verified successfully. Awaiting admin approval.'
            : 'Profile submitted successfully. Awaiting admin verification.'
        );
      }
    } catch (error) {
      logger.error({ error }, 'Error completing engineer profile');
      return ResponseHelper.serverError(c, 'Failed to complete profile');
    }
  }

  // Update engineer location (authenticated engineer)
  static async updateLocation(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { latitude, longitude } = body;

      // Validate coordinates
      if (typeof latitude !== 'number' || typeof longitude !== 'number') {
        return ResponseHelper.badRequest(c, 'Latitude and longitude must be numbers');
      }

      if (latitude < -90 || latitude > 90) {
        return ResponseHelper.badRequest(c, 'Latitude must be between -90 and 90');
      }

      if (longitude < -180 || longitude > 180) {
        return ResponseHelper.badRequest(c, 'Longitude must be between -180 and 180');
      }

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Verify user is an engineer
      const engineer = await engineersCollection.findOne({ userId: user.id });
      if (!engineer) {
        return ResponseHelper.forbidden(c, 'Only engineers can update location');
      }

      // Update location
      await engineersCollection.updateOne(
        { userId: user.id },
        {
          $set: {
            'location.latitude': latitude,
            'location.longitude': longitude,
            lastActiveAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );

      logger.info(
        { userId: user.id, engineerId: engineer.id, latitude, longitude },
        'Engineer location updated'
      );

      return ResponseHelper.ok(c, {
        location: { latitude, longitude },
        lastActiveAt: new Date(),
      }, 'Location updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error updating location');
      return ResponseHelper.serverError(c, 'Failed to update location');
    }
  }

  // Get engineer's bookings with filters (authenticated engineer)
  static async getMyBookings(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const filter = c.req.query('filter'); // requests, active, upcoming, completed, cancelled
      const skip = (page - 1) * limit;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');
      const bookingsCollection = db.collection('bookings');

      // Verify user is an engineer
      const engineer = await engineersCollection.findOne({ userId: user.id, isActive: true });
      if (!engineer) {
        return ResponseHelper.forbidden(c, 'Only engineers can view engineer bookings');
      }

      // Build query based on filter
      const query: any = { engineerId: engineer.id };

      if (filter) {
        switch (filter) {
          case 'requests':
            // Bookings awaiting engineer response
            query.status = 'awaiting_engineer';
            break;
          case 'active':
            // Bookings currently in progress
            query.status = { $in: ['confirmed', 'in-progress'] };
            break;
          case 'upcoming':
            // Confirmed bookings scheduled for future
            query.status = 'confirmed';
            query.scheduledDate = { $gte: new Date().toISOString().split('T')[0] };
            break;
          case 'completed':
            query.status = 'completed';
            break;
          case 'cancelled':
            query.status = 'cancelled';
            break;
          default:
            return ResponseHelper.badRequest(
              c,
              'Invalid filter. Use: requests, active, upcoming, completed, or cancelled'
            );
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

      // Populate service details
      const servicesCollection = db.collection('services');
      for (const booking of bookings) {
        const service = await servicesCollection.findOne({ id: booking.serviceId });
        booking.service = service;
      }

      logger.info(
        { engineerId: engineer.id, filter, count: bookings.length },
        'Fetched engineer bookings'
      );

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

  // Get booking details by ID (authenticated engineer)
  static async getBookingDetails(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('id');

      const db = await getDB();
      const engineersCollection = db.collection('engineers');
      const bookingsCollection = db.collection('bookings');
      const servicesCollection = db.collection('services');
      const reviewsCollection = db.collection('reviews');
      const quotationsCollection = db.collection('quotations');

      // Verify user is an engineer
      const engineer = await engineersCollection.findOne({ userId: user.id, isActive: true });
      if (!engineer) {
        return ResponseHelper.forbidden(c, 'Only engineers can view booking details');
      }

      // Get booking
      const booking = await bookingsCollection.findOne({
        id: bookingId,
        engineerId: engineer.id,
      });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found or not assigned to you');
      }

      // Populate service details
      const service = await servicesCollection.findOne({ id: booking.serviceId });

      // Get quotation if exists
      const quotation = await quotationsCollection.findOne({ bookingId });

      // Get review if exists
      const review = await reviewsCollection.findOne({ bookingId });

      // Calculate ETA (example: 20-30 mins based on distance)
      let eta = null;
      if (booking.status === 'confirmed' && engineer.location.latitude && engineer.location.longitude) {
        const distance = calculateDistance(
          engineer.location.latitude,
          engineer.location.longitude,
          booking.location.latitude,
          booking.location.longitude
        );
        const etaMinutes = Math.ceil(distance * 10); // Rough estimate: 10 mins per km
        eta = `${etaMinutes} - ${etaMinutes + 10} mins`;
      }

      // Build progress timeline
      const timeline = [
        {
          step: 'Pro Matched',
          status: booking.engineerId ? 'completed' : 'pending',
          timestamp: booking.createdAt,
        },
        {
          step: 'On the way',
          status: booking.status === 'confirmed' || booking.status === 'in-progress' || booking.status === 'completed' ? 'completed' : 'pending',
          timestamp: booking.status === 'confirmed' ? booking.updatedAt : null,
        },
        {
          step: 'Arrived',
          status: booking.status === 'in-progress' || booking.status === 'completed' ? 'completed' : 'pending',
          timestamp: booking.status === 'in-progress' ? booking.updatedAt : null,
        },
        {
          step: 'In progress',
          status: booking.status === 'in-progress' || booking.status === 'completed' ? 'completed' : 'pending',
          timestamp: booking.status === 'in-progress' ? booking.updatedAt : null,
        },
        {
          step: 'Completed',
          status: booking.status === 'completed' ? 'completed' : 'pending',
          timestamp: booking.status === 'completed' ? booking.updatedAt : null,
        },
      ];

      const bookingDetails = {
        ...booking,
        service,
        quotation,
        review,
        eta,
        timeline,
        engineer: {
          id: engineer.id,
          name: engineer.name,
          image: engineer.image,
          rating: engineer.rating,
          completedJobs: engineer.completedJobs,
          isVerified: engineer.isVerified,
        },
      };

      logger.info({ bookingId, engineerId: engineer.id }, 'Fetched booking details');

      return ResponseHelper.ok(c, { booking: bookingDetails });
    } catch (error) {
      logger.error({ error }, 'Error fetching booking details');
      return ResponseHelper.serverError(c, 'Failed to fetch booking details');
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

  // Admin: Get pending engineer verifications
  static async getPendingVerifications(c: Context) {
  try {
    const user = c.get('user');

    if (!user) {
      return ResponseHelper.unauthorized(c);
    }

    // Check if user is admin
    if (user.role !== 'admin') {
      return ResponseHelper.forbidden(c, 'Only admins can view pending verifications');
    }

    const page = parseInt(c.req.query('page') || '1');
    const limit = parseInt(c.req.query('limit') || '20');
    const skip = (page - 1) * limit;

    const db = await getDB();
    const engineersCollection = db.collection('engineers');
    const usersCollection = db.collection('user');

    // Get engineers with pending verification status
    const pendingEngineers = await engineersCollection
      .find({
        verificationStatus: 'pending',
        isActive: false
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();

    const total = await engineersCollection.countDocuments({
      verificationStatus: 'pending',
      isActive: false
    });

    // Enrich with user details
    const enrichedEngineers = await Promise.all(
      pendingEngineers.map(async (engineer) => {
        const userDetails = await usersCollection.findOne({ id: engineer.userId });
        return {
          ...engineer,
          user: {
            id: userDetails?.id,
            name: userDetails?.name,
            email: userDetails?.email,
            phone: userDetails?.phone,
          },
        };
      })
    );

    logger.info({
      adminId: user.id,
      count: enrichedEngineers.length,
      page,
      limit
    }, 'Admin fetched pending engineer verifications');

    return ResponseHelper.paginated(c, enrichedEngineers, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    logger.error({ error }, 'Error fetching pending verifications');
    return ResponseHelper.serverError(c, 'Failed to fetch pending verifications');
  }
}

  // Admin: Approve engineer verification
  static async approveEngineer(c: Context) {
  try {
    const user = c.get('user');

    if (!user) {
      return ResponseHelper.unauthorized(c);
    }

    // Check if user is admin
    if (user.role !== 'admin') {
      return ResponseHelper.forbidden(c, 'Only admins can approve engineers');
    }

    const { engineerId } = c.req.param();
    const body = await c.req.json();
    const { note } = body;

    const db = await getDB();
    const engineersCollection = db.collection('engineers');

    // Find engineer
    const engineer = await engineersCollection.findOne({ id: engineerId });

    if (!engineer) {
      return ResponseHelper.notFound(c, 'Engineer not found');
    }

    if (engineer.verificationStatus !== 'pending') {
      return ResponseHelper.badRequest(c, `Engineer is already ${engineer.verificationStatus}`);
    }

    // Approve engineer
    await engineersCollection.updateOne(
      { id: engineerId },
      {
        $set: {
          verificationStatus: 'approved',
          isActive: true,
          adminNote: note || 'Your registration has been approved',
          approvedBy: user.id,
          approvedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    logger.info({
      adminId: user.id,
      engineerId,
      note
    }, 'Admin approved engineer registration');

    return ResponseHelper.ok(c, {
      message: 'Engineer approved successfully',
      engineerId,
    });
  } catch (error) {
    logger.error({ error }, 'Error approving engineer');
    return ResponseHelper.serverError(c, 'Failed to approve engineer');
  }
}

  // Admin: Reject engineer verification
  static async rejectEngineer(c: Context) {
  try {
    const user = c.get('user');

    if (!user) {
      return ResponseHelper.unauthorized(c);
    }

    // Check if user is admin
    if (user.role !== 'admin') {
      return ResponseHelper.forbidden(c, 'Only admins can reject engineers');
    }

    const { engineerId } = c.req.param();
    const body = await c.req.json();
    const { note } = body;

    // Validate rejection note is provided
    if (!note || note.trim() === '') {
      return ResponseHelper.badRequest(c, 'Rejection note is required');
    }

    const db = await getDB();
    const engineersCollection = db.collection('engineers');

    // Find engineer
    const engineer = await engineersCollection.findOne({ id: engineerId });

    if (!engineer) {
      return ResponseHelper.notFound(c, 'Engineer not found');
    }

    if (engineer.verificationStatus !== 'pending') {
      return ResponseHelper.badRequest(c, `Engineer is already ${engineer.verificationStatus}`);
    }

    // Reject engineer
    await engineersCollection.updateOne(
      { id: engineerId },
      {
        $set: {
          verificationStatus: 'rejected',
          isActive: false,
          adminNote: note,
          rejectedBy: user.id,
          rejectedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );

    logger.info({
      adminId: user.id,
      engineerId,
      note
    }, 'Admin rejected engineer registration');

    return ResponseHelper.ok(c, {
      message: 'Engineer registration rejected',
      engineerId,
      note,
    });
  } catch (error) {
    logger.error({ error }, 'Error rejecting engineer');
    return ResponseHelper.serverError(c, 'Failed to reject engineer');
  }
}
}
