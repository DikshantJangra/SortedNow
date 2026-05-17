import { Context } from 'hono';
import { ObjectId } from 'mongodb';
import { getAuth } from './auth/better-auth.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { getDB } from '../db/index.js';

// Robust user lookup — handles old accounts (only _id/ObjectId), new accounts (string id field)
async function findUserInDB(db: any, sessionUser: any) {
  const col = db.collection('user');
  logger.info({ sessionUser }, 'findUserInDB called with sessionUser');
  
  const sessionUserId = sessionUser?.id || sessionUser?._id?.toString();
  if (!sessionUserId) {
    logger.warn('findUserInDB: sessionUser has no id or _id');
    return null;
  }

  // 1. Try string `id` field (new Better Auth accounts)
  let doc = await col.findOne({ id: sessionUserId });
  if (doc) {
    logger.info({ userId: sessionUserId }, 'findUserInDB: Matched by id field');
    return doc;
  }

  // 2. Try _id as plain string (legacy users with string _id, e.g. "6a05929f4eaad4625a6d40ed")
  doc = await col.findOne({ _id: sessionUserId });
  if (doc) {
    logger.info({ userId: sessionUserId }, 'findUserInDB: Matched by _id string');
    return doc;
  }

  // 3. Try MongoDB _id as ObjectId
  try {
    doc = await col.findOne({ _id: new ObjectId(sessionUserId) });
    if (doc) {
      logger.info({ userId: sessionUserId }, 'findUserInDB: Matched by _id ObjectId');
      return doc;
    }
  } catch (err) { /* sessionUserId is not a valid ObjectId — skip */ }

  // 4. Final fallback: match by email
  if (sessionUser.email) {
    doc = await col.findOne({ email: sessionUser.email });
    if (doc) {
      logger.info({ email: sessionUser.email }, 'findUserInDB: Matched by email');
      return doc;
    }
  }

  logger.warn({ sessionUser }, 'findUserInDB: No user document found via any strategy');
  return null;
}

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
          if (user.role === 'worker' || user.role === 'engineer' || user.role === 'Work as a Professional') {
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

      if ((user as any).role === 'worker' || (user as any).role === 'engineer' || (user as any).role === 'Work as a Professional') {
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

      const sessionUserId = sessionUser.id || sessionUser._id?.toString() || '';

      const db = await getDB();
      // Use robust multi-strategy lookup to handle both old and new account formats
      const dbUser = await findUserInDB(db, sessionUser);
      const user = dbUser || sessionUser;

      logger.info({ userId: sessionUserId, foundInDB: !!dbUser, homeAddress: !!(user as any).homeAddress }, 'getProfile DB lookup result');

      const userProfile = {
        id: sessionUserId,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        image: user.image || '',
        bio: user.bio || '',
        homeAddress: (user as any).homeAddress || null,
        role: user.role || sessionUser.role || 'user',
        emailVerified: user.emailVerified,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };

      const engineersCollection = db.collection('engineers');
      const engineerProfile = await engineersCollection.findOne({ userId: sessionUserId });

      logger.info({ userId: sessionUserId, hasEngineerProfile: !!engineerProfile, userProfile }, 'Fetched user profile - console response');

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
      // Use robust lookup to get the actual DB document (so we know the real _id)
      const dbUser = await findUserInDB(db, user);

      if (!dbUser) {
        logger.warn({ userId: user.id, email: user.email }, 'Could not find user in DB for bio/address update');
        return ResponseHelper.notFound(c, 'User not found');
      }

      const usersCollection = db.collection('user');
      const mongoUpdate: any = { updatedAt: new Date() };
      if ('bio' in body) mongoUpdate.bio = bio;
      if ('homeAddress' in body) mongoUpdate.homeAddress = homeAddress;

      // Use the DB document's own _id for a guaranteed match
      const result = await usersCollection.updateOne({ _id: dbUser._id }, { $set: mongoUpdate });

      logger.info({ userId: user.id, matched: result.matchedCount, modified: result.modifiedCount }, 'Bio and address updated successfully');

      return ResponseHelper.ok(c, {
        bio: 'bio' in body ? bio : dbUser.bio || '',
        homeAddress: 'homeAddress' in body ? homeAddress : dbUser.homeAddress || null,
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
