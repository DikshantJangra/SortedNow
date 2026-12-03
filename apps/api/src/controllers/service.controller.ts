import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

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

      return ResponseHelper.ok(c, { services });
    } catch (error) {
      logger.error({ error }, 'Error fetching services');
      return ResponseHelper.serverError(c, 'Failed to fetch services');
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
        return ResponseHelper.notFound(c, 'Service not found');
      }

      logger.info({ id }, 'Fetched service by ID');
      return ResponseHelper.ok(c, { service });
    } catch (error) {
      logger.error({ error }, 'Error fetching service');
      return ResponseHelper.serverError(c, 'Failed to fetch service');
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

      const validationError = ResponseHelper.validateRequired(
        { name, price, categoryId },
        ['name', 'price', 'categoryId']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      const db = await getDB();
      const servicesCollection = db.collection('services');
      const categoriesCollection = db.collection('categories');

      // Verify category exists
      const category = await categoriesCollection.findOne({ id: categoryId });
      if (!category) {
        return ResponseHelper.notFound(c, 'Category not found');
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

      return ResponseHelper.created(c, { service: newService }, 'Service created successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating service');
      return ResponseHelper.serverError(c, 'Failed to create service');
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
        return ResponseHelper.notFound(c, 'Service not found');
      }

      // If categoryId is being updated, verify it exists
      if (categoryId && categoryId !== existingService.categoryId) {
        const categoriesCollection = db.collection('categories');
        const category = await categoriesCollection.findOne({ id: categoryId });
        if (!category) {
          return ResponseHelper.notFound(c, 'Category not found');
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

      return ResponseHelper.ok(c, { service: updatedService }, 'Service updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error updating service');
      return ResponseHelper.serverError(c, 'Failed to update service');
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
        return ResponseHelper.notFound(c, 'Service not found');
      }

      logger.info({ id }, 'Service deleted');

      return ResponseHelper.ok(c, null, 'Service deleted successfully');
    } catch (error) {
      logger.error({ error }, 'Error deleting service');
      return ResponseHelper.serverError(c, 'Failed to delete service');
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
        return ResponseHelper.notFound(c, 'Category not found');
      }

      const services = await servicesCollection
        .find({ categoryId, isActive: true })
        .sort({ createdAt: -1 })
        .toArray();

      logger.info({ categoryId, count: services.length }, 'Fetched services by category');

      return ResponseHelper.ok(c, { category, services });
    } catch (error) {
      logger.error({ error }, 'Error fetching services by category');
      return ResponseHelper.serverError(c, 'Failed to fetch services');
    }
  }
}
