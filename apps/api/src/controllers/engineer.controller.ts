import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class EngineerController {
  // Get all engineers with pagination
  static async getAllEngineers(c: Context) {
    try {
      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const includeInactive = c.req.query('includeInactive') === 'true';
      const skip = (page - 1) * limit;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const filter: any = {};
      if (!includeInactive) {
        filter.isActive = true;
      }

      const [engineers, total] = await Promise.all([
        engineersCollection
          .find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        engineersCollection.countDocuments(filter),
      ]);

      logger.info({ page, limit, total }, 'Fetched engineers');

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
      logger.error({ error }, 'Error fetching engineers');
      return ResponseHelper.serverError(c, 'Failed to fetch engineers');
    }
  }

  // Get engineer by ID
  static async getEngineerById(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const engineersCollection = db.collection('engineers');
      const usersCollection = db.collection('user');
      const bookingsCollection = db.collection('bookings');

      const engineer = await engineersCollection.findOne({ id });

      if (!engineer) {
        logger.warn({ id }, 'Engineer not found');
        return ResponseHelper.notFound(c, 'Engineer not found');
      }

      // Enrich with user account details
      const user = await usersCollection.findOne({ id: engineer.userId });

      // Get booking stats
      const [totalBookings, completedBookings] = await Promise.all([
        bookingsCollection.countDocuments({ engineerId: id }),
        bookingsCollection.countDocuments({ engineerId: id, status: 'completed' }),
      ]);

      const successRate = totalBookings > 0
        ? Math.round((completedBookings / totalBookings) * 100)
        : 0;

      // Get total earnings from transactions
      const transactionsCollection = db.collection('transactions');
      const earningsAgg = await transactionsCollection.aggregate([
        { $match: { userId: engineer.userId, type: 'payout', status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]).toArray();
      const totalEarnings = earningsAgg[0]?.total || 0;

      const enriched = {
        // Professional info
        id: engineer.id,
        userId: engineer.userId,
        name: user?.name || engineer.name,
        email: user?.email || engineer.email,
        phone: user?.phone || engineer.phone || null,
        image: user?.image || engineer.image || null,
        primarySpecialty: engineer.primarySpecialty || null,
        category: engineer.category || null,
        yearsOfExperience: engineer.yearsOfExperience || null,
        // Verification
        idType: engineer.idType || null,
        idNumber: engineer.idNumber || null,
        idVerification: engineer.idVerification || null,
        verificationStatus: engineer.verificationStatus,
        isVerified: engineer.isVerified,
        isActive: engineer.isActive,
        adminNote: engineer.adminNote || null,
        approvedAt: engineer.approvedAt || null,
        rejectedAt: engineer.rejectedAt || null,
        // Location
        location: engineer.location || null,
        // Bank details
        bankDetails: engineer.bankDetails || null,
        // Guarantor
        guarantor: engineer.guarantor || null,
        guarantorVerification: engineer.guarantorVerification || null,
        // Stats
        rating: engineer.rating || 0,
        completedJobs: completedBookings,
        totalBookings,
        successRate,
        totalEarnings,
        // Dates
        joinedDate: user?.createdAt || engineer.createdAt,
        createdAt: engineer.createdAt,
        updatedAt: engineer.updatedAt,
      };

      logger.info({ id }, 'Fetched engineer by ID');
      return ResponseHelper.ok(c, { engineer: enriched });
    } catch (error) {
      logger.error({ error }, 'Error fetching engineer');
      return ResponseHelper.serverError(c, 'Failed to fetch engineer');
    }
  }

  // Create engineer
  static async createEngineer(c: Context) {
    try {
      const body = await c.req.json();
      const { name, email, phone, assignedServices = [], image } = body;

      const validationError = ResponseHelper.validateRequired(
        { name, email, phone },
        ['name', 'email', 'phone']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Check if email already exists
      const existingEngineer = await engineersCollection.findOne({ email });
      if (existingEngineer) {
        return ResponseHelper.conflict(c, 'Engineer with this email already exists');
      }

      // Validate assigned services exist
      if (assignedServices.length > 0) {
        const servicesCollection = db.collection('services');
        const services = await servicesCollection
          .find({ id: { $in: assignedServices } })
          .toArray();

        if (services.length !== assignedServices.length) {
          return ResponseHelper.notFound(c, 'One or more assigned services not found');
        }
      }

      const newEngineer = {
        id: crypto.randomUUID(),
        name,
        email,
        phone,
        assignedServices,
        image: image || '',
        isActive: true,
        isOnline: false,
        lastActivityAt: null,
        location: {
          latitude: null,
          longitude: null,
        },
        rating: 0,
        completedJobs: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await engineersCollection.insertOne(newEngineer);

      logger.info({ name, email }, 'Engineer created');

      return ResponseHelper.created(c, { engineer: newEngineer }, 'Engineer created successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating engineer');
      return ResponseHelper.serverError(c, 'Failed to create engineer');
    }
  }

  // Update engineer
  static async updateEngineer(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { name, email, phone, assignedServices, image, isActive, location } = body;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Check if engineer exists
      const existingEngineer = await engineersCollection.findOne({ id });
      if (!existingEngineer) {
        return ResponseHelper.notFound(c, 'Engineer not found');
      }

      // Check email uniqueness if being updated
      if (email && email !== existingEngineer.email) {
        const emailExists = await engineersCollection.findOne({ email });
        if (emailExists) {
          return ResponseHelper.conflict(c, 'Engineer with this email already exists');
        }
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

      if (name !== undefined) updateData.name = name;
      if (email !== undefined) updateData.email = email;
      if (phone !== undefined) updateData.phone = phone;
      if (assignedServices !== undefined) updateData.assignedServices = assignedServices;
      if (image !== undefined) updateData.image = image;
      if (isActive !== undefined) updateData.isActive = isActive;
      if (location !== undefined) updateData.location = location;

      await engineersCollection.updateOne(
        { id },
        { $set: updateData }
      );

      const updatedEngineer = await engineersCollection.findOne({ id });

      logger.info({ id, updates: Object.keys(updateData) }, 'Engineer updated');

      return ResponseHelper.ok(c, { engineer: updatedEngineer }, 'Engineer updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error updating engineer');
      return ResponseHelper.serverError(c, 'Failed to update engineer');
    }
  }

  // Soft delete engineer
  static async deleteEngineer(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Try by engineer's own id first, then by userId (user's MongoDB _id)
      const engineer = await engineersCollection.findOne({ id }) ||
        await engineersCollection.findOne({ userId: id });

      if (engineer) {
        await engineersCollection.updateOne(
          { _id: engineer._id },
          {
            $set: {
              isActive: false,
              isVerified: false,
              verificationStatus: 'deleted',
              updatedAt: new Date(),
            },
          }
        );
        logger.info({ id, engineerId: engineer.id }, 'Engineer profile soft deleted');
      } else {
        logger.warn({ id }, 'No engineer profile found, soft-deleting user account only');
      }

      // Always ban the user account (soft delete)
      const usersCollection = db.collection('user');
      await usersCollection.updateOne(
        { id },
        { $set: { banned: true, banReason: 'Deleted by admin', updatedAt: new Date() } }
      );

      logger.info({ id }, 'Professional deleted successfully');
      return ResponseHelper.ok(c, null, 'Professional deleted successfully');
    } catch (error) {
      logger.error({ error }, 'Error deleting engineer');
      return ResponseHelper.serverError(c, 'Failed to delete engineer');
    }
  }
}
