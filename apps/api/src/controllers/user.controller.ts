import { Context } from 'hono';
import { getAuth } from './auth/better-auth.js';
import { logger } from '../lib/logger.js';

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

      logger.info({ page, limit }, 'Fetched users via Better Auth admin API');

      return c.json({
        users: result.users,
        pagination: {
          page,
          limit,
          total: result.total,
          totalPages: Math.ceil(result.total / limit),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching users');
      return c.json({ error: 'Failed to fetch users' }, 500);
    }
  }

  // Get user by ID
  static async getUserById(c: Context) {
    try {
      const id = c.req.param('id');
      const auth = await getAuth();

      const user = await auth.api.getUser({
        headers: c.req.raw.headers,
        query: { id: id }, // Use 'id' instead of 'userId'
      });

      if (!user) {
        logger.warn({ id }, 'User not found');
        return c.json({ error: 'User not found' }, 404);
      }

      logger.info({ id }, 'Fetched user by ID');
      return c.json({ user });
    } catch (error) {
      logger.error({ error }, 'Error fetching user');
      return c.json({ error: 'Failed to fetch user' }, 500);
    }
  }

  // Create user (admin only) - using Better Auth admin API
  static async createUser(c: Context) {
    try {
      const body = await c.req.json();
      const { email, name, password, role = 'user' } = body;

      if (!email || !name || !password) {
        return c.json({ error: 'Email, name, and password are required' }, 400);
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
        },
      });

      logger.info({ email, role }, 'User created via Better Auth admin API');

      return c.json({ 
        message: 'User created successfully',
        user: result
      }, 201);
    } catch (error: any) {
      logger.error({ error }, 'Error creating user');
      return c.json({ 
        error: error.message || 'Failed to create user' 
      }, 500);
    }
  }

  // Update user (admin only) - using Better Auth admin API
  static async updateUser(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { name, email, role, emailVerified, banned } = body;

      const auth = await getAuth();

      const updateData: any = {
        id: id, // Use 'id' instead of 'userId'
      };
      if (name !== undefined) updateData.name = name;
      if (email !== undefined) updateData.email = email;
      if (role !== undefined) updateData.role = role;
      if (emailVerified !== undefined) updateData.emailVerified = emailVerified;
      if (banned !== undefined) updateData.banned = banned;

      // Use Better Auth admin API to update user
      const result = await auth.api.updateUser({
        headers: c.req.raw.headers,
        body: updateData,
      });

      logger.info({ id, updates: Object.keys(updateData) }, 'User updated via Better Auth admin API');

      return c.json({ 
        message: 'User updated successfully',
        user: result
      });
    } catch (error: any) {
      logger.error({ error }, 'Error updating user');
      return c.json({ 
        error: error.message || 'Failed to update user' 
      }, 500);
    }
  }

  // Update password (authenticated user can update their own password)
  static async updatePassword(c: Context) {
    try {
      const user = c.get('user');
      
      if (!user) {
        return c.json({ error: 'Unauthorized' }, 401);
      }

      const body = await c.req.json();
      const { currentPassword, newPassword } = body;

      if (!currentPassword || !newPassword) {
        return c.json({ error: 'Current password and new password are required' }, 400);
      }

      if (newPassword.length < 8) {
        return c.json({ error: 'New password must be at least 8 characters' }, 400);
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

      return c.json({ 
        message: 'Password updated successfully'
      });
    } catch (error: any) {
      logger.error({ error }, 'Error updating password');
      return c.json({ 
        error: error.message || 'Failed to update password. Please check your current password.' 
      }, 500);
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
          id: id, // Use 'id' instead of 'userId'
          banReason,
          banExpiresIn, // Duration in seconds
        },
      });

      logger.info({ id }, 'User ban status updated');

      return c.json({ 
        message: 'User banned successfully',
        user: result
      });
    } catch (error: any) {
      logger.error({ error }, 'Error banning/unbanning user');
      return c.json({ 
        error: error.message || 'Failed to update ban status' 
      }, 500);
    }
  }
}
