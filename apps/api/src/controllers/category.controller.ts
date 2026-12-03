import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class CategoryController {
  // Get all categories
  static async getAllCategories(c: Context) {
    try {
      const db = await getDB();
      const categoriesCollection = db.collection('categories');

      const categories = await categoriesCollection
        .find({})
        .sort({ createdAt: -1 })
        .toArray();

      logger.info({ count: categories.length }, 'Fetched all categories');

      return ResponseHelper.ok(c, { categories });
    } catch (error) {
      logger.error({ error }, 'Error fetching categories');
      return ResponseHelper.serverError(c, 'Failed to fetch categories');
    }
  }

  // Get category by ID
  static async getCategoryById(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const categoriesCollection = db.collection('categories');

      const category = await categoriesCollection.findOne({ id });

      if (!category) {
        logger.warn({ id }, 'Category not found');
        return ResponseHelper.notFound(c, 'Category not found');
      }

      logger.info({ id }, 'Fetched category by ID');
      return ResponseHelper.ok(c, { category });
    } catch (error) {
      logger.error({ error }, 'Error fetching category');
      return ResponseHelper.serverError(c, 'Failed to fetch category');
    }
  }

  // Create category (admin only)
  static async createCategory(c: Context) {
    try {
      const body = await c.req.json();
      const { name, description, icon } = body;

      if (!name) {
        return ResponseHelper.badRequest(c, 'Category name is required');
      }

      const db = await getDB();
      const categoriesCollection = db.collection('categories');

      // Check if category with same name exists
      const existingCategory = await categoriesCollection.findOne({ 
        name: { $regex: new RegExp(`^${name}$`, 'i') } 
      });

      if (existingCategory) {
        return ResponseHelper.badRequest(c, 'Category with this name already exists');
      }

      const newCategory = {
        id: crypto.randomUUID(),
        name,
        description: description || '',
        icon: icon || '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await categoriesCollection.insertOne(newCategory);

      logger.info({ name }, 'Category created');

      return ResponseHelper.created(c, { category: newCategory }, 'Category created successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating category');
      return ResponseHelper.serverError(c, 'Failed to create category');
    }
  }

  // Update category (admin only)
  static async updateCategory(c: Context) {
    try {
      const id = c.req.param('id');
      const body = await c.req.json();
      const { name, description, icon } = body;

      const db = await getDB();
      const categoriesCollection = db.collection('categories');

      // Check if category exists
      const existingCategory = await categoriesCollection.findOne({ id });
      if (!existingCategory) {
        return ResponseHelper.notFound(c, 'Category not found');
      }

      // Check if new name conflicts with another category
      if (name && name !== existingCategory.name) {
        const nameConflict = await categoriesCollection.findOne({
          id: { $ne: id },
          name: { $regex: new RegExp(`^${name}$`, 'i') }
        });

        if (nameConflict) {
          return ResponseHelper.badRequest(c, 'Category with this name already exists');
        }
      }

      const updateData: any = {
        updatedAt: new Date(),
      };

      if (name !== undefined) updateData.name = name;
      if (description !== undefined) updateData.description = description;
      if (icon !== undefined) updateData.icon = icon;

      await categoriesCollection.updateOne(
        { id },
        { $set: updateData }
      );

      const updatedCategory = await categoriesCollection.findOne({ id });

      logger.info({ id, updates: Object.keys(updateData) }, 'Category updated');

      return ResponseHelper.ok(c, { category: updatedCategory }, 'Category updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error updating category');
      return ResponseHelper.serverError(c, 'Failed to update category');
    }
  }

  // Delete category (admin only)
  static async deleteCategory(c: Context) {
    try {
      const id = c.req.param('id');
      const db = await getDB();
      const categoriesCollection = db.collection('categories');

      const result = await categoriesCollection.deleteOne({ id });

      if (result.deletedCount === 0) {
        logger.warn({ id }, 'Category not found for deletion');
        return ResponseHelper.notFound(c, 'Category not found');
      }

      logger.info({ id }, 'Category deleted');

      return ResponseHelper.ok(c, null, 'Category deleted successfully');
    } catch (error) {
      logger.error({ error }, 'Error deleting category');
      return ResponseHelper.serverError(c, 'Failed to delete category');
    }
  }
}
