import { Context } from 'hono';
import { getAuth } from './auth/better-auth.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { getDB } from '../db/index.js';

export class UserController {
  // Get all users with pagination
  static async getAllUsers(c: Context) {
    try {
      const page = Number(c.req.query('page')) || 1;
      const limit = Number(c.req.query('limit')) || 10;
      const skip = (page - 1) * limit;

      const auth = await getAuth();

      // Use Better Auth admin API to list users
      const result = await auth.api.listUsers({
        headers: c.req.raw.headers,
        query: {
          limit: limit.toString(),
          offset: skip.toString(),
        },
      });

      // Enrich worker users with their engineer profile
      const db = await getDB();
      const engineersCollection = db.collection('engineers');
      const categoriesCollection = db.collection('categories');

      const enrichedUsers = await Promise.all(
        result.users.map(async (user: any) => {
          if (user.role === 'worker' || user.role === 'engineer') {
            const engineerProfile = await engineersCollection.findOne({ userId: user.id });
            if (engineerProfile?.category) {
              const category = await categoriesCollection.findOne({ id: engineerProfile.category });
              if (category) {
                engineerProfile.categoryName = category.name;
              }
            }
            return { ...user, engineerProfile: engineerProfile || null };
          }
          return user;
        })
      );

      logger.info({ page, limit }, 'Fetched users via Better Auth admin API');

      return ResponseHelper.paginated(
        c,
        enrichedUsers,
        {
          page,
          limit,
          total: result.total,
          totalPages: Math.ceil(result.total / limit),
        }
      );
    } catch (error) {
      logger.error({ error }, 'Error fetching users');
      return ResponseHelper.serverError(c, 'Failed to fetch users');
    }
  }

  // Get user by ID
  static async getUserById(c: Context) {
    try {
      const id = c.req.param('id');

      if (!id) {
        return ResponseHelper.badRequest(c, 'User ID is required');
      }

      const auth = await getAuth();

      const user = await auth.api.getUser({
        headers: c.req.raw.headers,
        query: { id },
      });

      if (!user) {
        logger.warn({ id }, 'User not found');
        return ResponseHelper.notFound(c, 'User not found');
      }

      // Enrich with engineer profile and stats if worker
      const db = await getDB();
      let engineerProfile = null;

      if ((user as any).role === 'worker' || (user as any).role === 'engineer') {
        const engineersCollection = db.collection('engineers');
        const bookingsCollection = db.collection('bookings');
        const transactionsCollection = db.collection('transactions');

        engineerProfile = await engineersCollection.findOne({ userId: id });

        if (engineerProfile) {
          const categoriesCollection = db.collection('categories');
          const [totalBookings, completedBookings, earningsAgg, category] = await Promise.all([
            bookingsCollection.countDocuments({ engineerId: engineerProfile.id }),
            bookingsCollection.countDocuments({ engineerId: engineerProfile.id, status: 'completed' }),
            transactionsCollection.aggregate([
              { $match: { userId: id, type: 'payout', status: 'completed' } },
              { $group: { _id: null, total: { $sum: '$amount' } } },
            ]).toArray(),
            engineerProfile.category
              ? categoriesCollection.findOne({ id: engineerProfile.category })
              : Promise.resolve(null),
          ]);

          const successRate = totalBookings > 0
            ? Math.round((completedBookings / totalBookings) * 100)
            : 0;

          engineerProfile = {
            ...engineerProfile,
            categoryName: category?.name || null,
            totalBookings,
            completedJobs: completedBookings,
            successRate,
            totalEarnings: earningsAgg[0]?.total || 0,
          };
        }
      }

      logger.info({ id }, 'Fetched user by ID');
      return ResponseHelper.ok(c, { user, engineerProfile });
    } catch (error) {
      logger.error({ error }, 'Error fetching user');
      return ResponseHelper.serverError(c, 'Failed to fetch user');
    }
  }

  // Create user (admin only) - using Better Auth admin API
  static async createUser(c: Context) {
    try {
      const body = await c.req.json();
      const { email, name, password, role = 'user', phone } = body;

      const validationError = ResponseHelper.validateRequired(
        { email, name, password },
        ['email', 'name', 'password']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      const auth = await getAuth();

      // Use Better Auth admin API to create user
      const result = await auth.api.createUser({
        headers: c.req.raw.headers,
        body: {
          email,
          name,
          password,
          role,
          data: {
            phone: phone || '',
          },
        },
      });

      logger.info({ email, role }, 'User created via Better Auth admin API');

      return ResponseHelper.created(c, { user: result }, 'User created successfully');
    } catch (error: any) {
      logger.error({ error }, 'Error creating user');
      return ResponseHelper.serverError(c, error.message || 'Failed to create user');
    }
  }

  // Update user (admin only) - using Better Auth admin API
  static async updateUser(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { name, email, role, emailVerified, banned, phone } = body;

      const auth = await getAuth();

      const updateData: any = {
        id: id, // Use 'id' instead of 'userId'
      };
      if (name !== undefined) updateData.name = name;
      if (email !== undefined) updateData.email = email;
      if (role !== undefined) updateData.role = role;
      if (emailVerified !== undefined) updateData.emailVerified = emailVerified;
      if (banned !== undefined) updateData.banned = banned;
      if (phone !== undefined) updateData.phone = phone;

      // Use Better Auth admin API to update user
      const result = await auth.api.updateUser({
        headers: c.req.raw.headers,
        body: updateData,
      });

      logger.info({ id, updates: Object.keys(updateData) }, 'User updated via Better Auth admin API');

      return ResponseHelper.ok(c, { user: result }, 'User updated successfully');
    } catch (error: any) {
      logger.error({ error }, 'Error updating user');
      return ResponseHelper.serverError(c, error.message || 'Failed to update user');
    }
  }

  // Update password (authenticated user can update their own password)
  static async updatePassword(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { currentPassword, newPassword } = body;

      const validationError = ResponseHelper.validateRequired(
        { currentPassword, newPassword },
        ['currentPassword', 'newPassword']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      if (newPassword.length < 8) {
        return ResponseHelper.badRequest(c, 'New password must be at least 8 characters');
      }

      const auth = await getAuth();

      // Use Better Auth API to change password
      await auth.api.changePassword({
        headers: c.req.raw.headers,
        body: {
          currentPassword,
          newPassword,
        },
      });

      logger.info({ userId: user.id }, 'Password updated successfully');

      return ResponseHelper.ok(c, null, 'Password updated successfully');
    } catch (error: any) {
      logger.error({ error }, 'Error updating password');
      return ResponseHelper.serverError(c, error.message || 'Failed to update password. Please check your current password.');
    }
  }

  // Get user profile (authenticated user) - includes engineer profile if user is an engineer
  static async getProfile(c: Context) {
    try {
      const sessionUser = c.get('user');

      if (!sessionUser) {
        return ResponseHelper.unauthorized(c);
      }

      // Fetch fresh from DB — session user (cookie path) lacks custom fields like bio/homeAddress
      const db = await getDB();
      const usersCollection = db.collection('user');
      const user = await usersCollection.findOne({ id: sessionUser.id }) || sessionUser;

      const userProfile = {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        image: user.image || '',
        bio: user.bio || '',
        homeAddress: user.homeAddress || null,
        role: user.role || 'user',
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };

      // Check if user is an engineer and fetch engineer profile
      const { getDB } = await import('../db/index.js');
      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const engineerProfile = await engineersCollection.findOne({ userId: user.id });

      logger.info({ userId: user.id, hasEngineerProfile: !!engineerProfile }, 'Fetched user profile');

      return ResponseHelper.ok(c, {
        user: userProfile,
        engineerProfile: engineerProfile || null,
      });
    } catch (error: any) {
      logger.error({ error }, 'Error fetching profile');
      return ResponseHelper.serverError(c, 'Failed to fetch profile');
    }
  }

  // Update user profile (authenticated user)
  static async updateProfile(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { name, phone, image } = body;

      if (!name) {
        return ResponseHelper.badRequest(c, 'Name is required');
      }

      const auth = await getAuth();

      const updateData: any = {
        id: user.id,
        name,
      };

      if (phone !== undefined) updateData.phone = phone;
      if (image !== undefined) updateData.image = image;

      // Use Better Auth admin API to update user profile
      await auth.api.updateUser({
        headers: c.req.raw.headers,
        body: updateData,
      });

      logger.info({ userId: user.id, updates: Object.keys(updateData) }, 'Profile updated successfully');

      return ResponseHelper.ok(c, {
        user: {
          id: user.id,
          name: name,
          email: user.email, // Email cannot be changed
          phone: phone || '',
          image: image || '',
          bio: user.bio || '',
          homeAddress: user.homeAddress || null,
          role: user.role || 'user',
          emailVerified: user.emailVerified,
          createdAt: user.createdAt,
          updatedAt: new Date(),
        }
      }, 'Profile updated successfully');
    } catch (error: any) {
      logger.error({ error }, 'Error updating profile');
      return ResponseHelper.serverError(c, error.message || 'Failed to update profile');
    }
  }

  // Get address (authenticated user)
  static async getBioAndAddress(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      logger.info({ userId: user.id }, 'Fetched address');

      return ResponseHelper.ok(c, {
        homeAddress: user.homeAddress || null,
      });
    } catch (error: any) {
      logger.error({ error }, 'Error fetching address');
      return ResponseHelper.serverError(c, 'Failed to fetch address');
    }
  }

  // Update bio and address (authenticated user - works for both customers and engineers)
  static async updateBioAndAddress(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { bio, homeAddress } = body;

      if (!('bio' in body) && !('homeAddress' in body)) {
        return ResponseHelper.badRequest(c, 'No valid fields provided for update (bio or homeAddress)');
      }

      const db = await getDB();
      const usersCollection = db.collection('user');

      const mongoUpdate: any = { updatedAt: new Date() };
      if ('bio' in body) mongoUpdate.bio = bio;
      if ('homeAddress' in body) mongoUpdate.homeAddress = homeAddress;

      // Use _id (MongoDB native) when available, fall back to string id field
      const filter = (user as any)._id ? { _id: (user as any)._id } : { id: user.id };
      const result = await usersCollection.updateOne(filter, { $set: mongoUpdate });

      logger.info({ userId: user.id, filter, matched: result.matchedCount, modified: result.modifiedCount, updates: Object.keys(mongoUpdate) }, 'Bio and address updated successfully');

      return ResponseHelper.ok(c, {
        bio: 'bio' in body ? bio : (user as any).bio || '',
        homeAddress: 'homeAddress' in body ? homeAddress : (user as any).homeAddress || null,
      }, 'Bio and address updated successfully');
    } catch (error: any) {
      logger.error({ error }, 'Error updating bio and address');
      return ResponseHelper.serverError(c, error.message || 'Failed to update bio and address');
    }
  }

  // Ban/Unban user (admin only)
  static async banUser(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { banReason, banExpiresIn } = body;

      const auth = await getAuth();

      // Use Better Auth admin API to ban/unban user
      const result = await auth.api.banUser({
        headers: c.req.raw.headers,
        body: {
          userId: id, // Use 'userId' for banUser API
          banReason,
          banExpiresIn, // Duration in seconds
        },
      });

      logger.info({ id }, 'User ban status updated');

      return ResponseHelper.ok(c, { user: result }, 'User banned successfully');
    } catch (error: any) {
      logger.error({ error }, 'Error banning/unbanning user');
      return ResponseHelper.serverError(c, error.message || 'Failed to update ban status');
    }
  }
}
