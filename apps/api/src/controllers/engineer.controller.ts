import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';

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

      return c.json({
        engineers,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching engineers');
      return c.json({ error: 'Failed to fetch engineers' }, 500);
    }
  }

  // Get engineer by ID
  static async getEngineerById(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const engineer = await engineersCollection.findOne({ id });

      if (!engineer) {
        logger.warn({ id }, 'Engineer not found');
        return c.json({ error: 'Engineer not found' }, 404);
      }

      logger.info({ id }, 'Fetched engineer by ID');
      return c.json({ engineer });
    } catch (error) {
      logger.error({ error }, 'Error fetching engineer');
      return c.json({ error: 'Failed to fetch engineer' }, 500);
    }
  }

  // Create engineer
  static async createEngineer(c: Context) {
    try {
      const body = await c.req.json();
      const { name, email, phone, assignedServices = [], image } = body;

      if (!name || !email || !phone) {
        return c.json({
          error: 'Name, email, and phone are required',
        }, 400);
      }

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Check if email already exists
      const existingEngineer = await engineersCollection.findOne({ email });
      if (existingEngineer) {
        return c.json({ error: 'Engineer with this email already exists' }, 409);
      }

      // Validate assigned services exist
      if (assignedServices.length > 0) {
        const servicesCollection = db.collection('services');
        const services = await servicesCollection
          .find({ id: { $in: assignedServices } })
          .toArray();

        if (services.length !== assignedServices.length) {
          return c.json({ error: 'One or more assigned services not found' }, 404);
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
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await engineersCollection.insertOne(newEngineer);

      logger.info({ name, email }, 'Engineer created');

      return c.json({
        message: 'Engineer created successfully',
        engineer: newEngineer,
      }, 201);
    } catch (error) {
      logger.error({ error }, 'Error creating engineer');
      return c.json({ error: 'Failed to create engineer' }, 500);
    }
  }

  // Update engineer
  static async updateEngineer(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { name, email, phone, assignedServices, image, isActive } = body;

      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      // Check if engineer exists
      const existingEngineer = await engineersCollection.findOne({ id });
      if (!existingEngineer) {
        return c.json({ error: 'Engineer not found' }, 404);
      }

      // Check email uniqueness if being updated
      if (email && email !== existingEngineer.email) {
        const emailExists = await engineersCollection.findOne({ email });
        if (emailExists) {
          return c.json({ error: 'Engineer with this email already exists' }, 409);
        }
      }

      // Validate assigned services if provided
      if (assignedServices && assignedServices.length > 0) {
        const servicesCollection = db.collection('services');
        const services = await servicesCollection
          .find({ id: { $in: assignedServices } })
          .toArray();

        if (services.length !== assignedServices.length) {
          return c.json({ error: 'One or more assigned services not found' }, 404);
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

      await engineersCollection.updateOne(
        { id },
        { $set: updateData }
      );

      const updatedEngineer = await engineersCollection.findOne({ id });

      logger.info({ id, updates: Object.keys(updateData) }, 'Engineer updated');

      return c.json({
        message: 'Engineer updated successfully',
        engineer: updatedEngineer,
      });
    } catch (error) {
      logger.error({ error }, 'Error updating engineer');
      return c.json({ error: 'Failed to update engineer' }, 500);
    }
  }

  // Soft delete engineer
  static async deleteEngineer(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const engineer = await engineersCollection.findOne({ id });

      if (!engineer) {
        logger.warn({ id }, 'Engineer not found for deletion');
        return c.json({ error: 'Engineer not found' }, 404);
      }

      await engineersCollection.updateOne(
        { id },
        {
          $set: {
            isActive: false,
            updatedAt: new Date(),
          },
        }
      );

      logger.info({ id }, 'Engineer soft deleted');

      return c.json({ message: 'Engineer deleted successfully' });
    } catch (error) {
      logger.error({ error }, 'Error deleting engineer');
      return c.json({ error: 'Failed to delete engineer' }, 500);
    }
  }
}
