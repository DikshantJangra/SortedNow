import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';

export class ServiceController {
  // Get all services (with optional category filter)
  static async getAllServices(c: Context) {
    try {
      const categoryId = c.req.query('categoryId');
      const db = await getDB();
      const servicesCollection = db.collection('services');

      const filter: any = {};
      if (categoryId) {
        filter.categoryId = categoryId;
      }

      const services = await servicesCollection
        .find(filter)
        .sort({ createdAt: -1 })
        .toArray();

      logger.info({ count: services.length, categoryId }, 'Fetched services');

      return c.json({ services });
    } catch (error) {
      logger.error({ error }, 'Error fetching services');
      return c.json({ error: 'Failed to fetch services' }, 500);
    }
  }

  // Get service by ID
  static async getServiceById(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const servicesCollection = db.collection('services');

      const service = await servicesCollection.findOne({ id });

      if (!service) {
        logger.warn({ id }, 'Service not found');
        return c.json({ error: 'Service not found' }, 404);
      }

      logger.info({ id }, 'Fetched service by ID');
      return c.json({ service });
    } catch (error) {
      logger.error({ error }, 'Error fetching service');
      return c.json({ error: 'Failed to fetch service' }, 500);
    }
  }

  // Create service (admin only)
  static async createService(c: Context) {
    try {
      const body = await c.req.json();
      const { 
        name, 
        description, 
        price, 
        categoryId,
        duration,
        image,
        isActive = true 
      } = body;

      if (!name || !price || !categoryId) {
        return c.json({ 
          error: 'Name, price, and categoryId are required' 
        }, 400);
      }

      const db = await getDB();
      const servicesCollection = db.collection('services');
      const categoriesCollection = db.collection('categories');

      // Verify category exists
      const category = await categoriesCollection.findOne({ id: categoryId });
      if (!category) {
        return c.json({ error: 'Category not found' }, 404);
      }

      const newService = {
        id: crypto.randomUUID(),
        name,
        description: description || '',
        price: Number(price),
        categoryId,
        duration: duration || null, // Duration in minutes
        image: image || '',
        isActive,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await servicesCollection.insertOne(newService);

      logger.info({ name, categoryId }, 'Service created');

      return c.json({ 
        message: 'Service created successfully',
        service: newService
      }, 201);
    } catch (error) {
      logger.error({ error }, 'Error creating service');
      return c.json({ error: 'Failed to create service' }, 500);
    }
  }

  // Update service (admin only)
  static async updateService(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { name, description, price, categoryId, duration, image, isActive } = body;

      const db = await getDB();
      const servicesCollection = db.collection('services');

      // Check if service exists
      const existingService = await servicesCollection.findOne({ id });
      if (!existingService) {
        return c.json({ error: 'Service not found' }, 404);
      }

      // If categoryId is being updated, verify it exists
      if (categoryId && categoryId !== existingService.categoryId) {
        const categoriesCollection = db.collection('categories');
        const category = await categoriesCollection.findOne({ id: categoryId });
        if (!category) {
          return c.json({ error: 'Category not found' }, 404);
        }
      }

      const updateData: any = {
        updatedAt: new Date(),
      };

      if (name !== undefined) updateData.name = name;
      if (description !== undefined) updateData.description = description;
      if (price !== undefined) updateData.price = Number(price);
      if (categoryId !== undefined) updateData.categoryId = categoryId;
      if (duration !== undefined) updateData.duration = duration;
      if (image !== undefined) updateData.image = image;
      if (isActive !== undefined) updateData.isActive = isActive;

      await servicesCollection.updateOne(
        { id },
        { $set: updateData }
      );

      const updatedService = await servicesCollection.findOne({ id });

      logger.info({ id, updates: Object.keys(updateData) }, 'Service updated');

      return c.json({ 
        message: 'Service updated successfully',
        service: updatedService
      });
    } catch (error) {
      logger.error({ error }, 'Error updating service');
      return c.json({ error: 'Failed to update service' }, 500);
    }
  }

  // Delete service (admin only)
  static async deleteService(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const servicesCollection = db.collection('services');

      const result = await servicesCollection.deleteOne({ id });

      if (result.deletedCount === 0) {
        logger.warn({ id }, 'Service not found for deletion');
        return c.json({ error: 'Service not found' }, 404);
      }

      logger.info({ id }, 'Service deleted');

      return c.json({ message: 'Service deleted successfully' });
    } catch (error) {
      logger.error({ error }, 'Error deleting service');
      return c.json({ error: 'Failed to delete service' }, 500);
    }
  }

  // Get services by category
  static async getServicesByCategory(c: Context) {
    try {
      const categoryId = c.req.param('categoryId');
      const db = await getDB();
      const servicesCollection = db.collection('services');
      const categoriesCollection = db.collection('categories');

      // Verify category exists
      const category = await categoriesCollection.findOne({ id: categoryId });
      if (!category) {
        return c.json({ error: 'Category not found' }, 404);
      }

      const services = await servicesCollection
        .find({ categoryId, isActive: true })
        .sort({ createdAt: -1 })
        .toArray();

      logger.info({ categoryId, count: services.length }, 'Fetched services by category');

      return c.json({ 
        category,
        services 
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching services by category');
      return c.json({ error: 'Failed to fetch services' }, 500);
    }
  }
}
