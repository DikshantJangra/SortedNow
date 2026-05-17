import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class DashboardController {
  // Get engineer dashboard stats
  static async getEngineerDashboard(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      // Check if user is an engineer - accept any non-admin role that has an engineer profile
      const db = await getDB();
      const engineersCollection = db.collection('engineers');
      const bookingsCollection = db.collection('bookings');
      const reviewsCollection = db.collection('reviews');
      const transactionsCollection = db.collection('transactions');
      const servicesCollection = db.collection('services');

      // Get engineer profile
      const engineer = await engineersCollection.findOne({ userId: user.id });

      if (!engineer) {
        return ResponseHelper.notFound(c, 'Engineer profile not found');
      }

      // 1. Total Earnings - Sum of all earnings from completed bookings
      const earningsResult = await transactionsCollection
        .aggregate([
          {
            $match: {
              userId: user.id,
              type: 'escrow_release',
              status: 'completed',
            },
          },
          {
            $group: {
              _id: null,
              totalEarnings: { $sum: '$amount' },
            },
          },
        ])
        .toArray();

      const totalEarnings = earningsResult.length > 0 ? earningsResult[0].totalEarnings : 0;

      // 2. Completed Jobs - Count of completed bookings
      const completedJobs = await bookingsCollection.countDocuments({
        engineerId: engineer.id,
        status: 'completed',
      });

      // 3. Active Requests - Count of awaiting_engineer bookings assigned to this engineer
      const activeRequests = await bookingsCollection.countDocuments({
        engineerId: engineer.id,
        status: { $in: ['awaiting_engineer', 'confirmed', 'in-progress'] },
      });

      // 4. Average Rating - From reviews
      const ratingResult = await reviewsCollection
        .aggregate([
          {
            $match: {
              engineerId: engineer.id,
            },
          },
          {
            $group: {
              _id: null,
              avgRating: { $avg: '$rating' },
              totalReviews: { $sum: 1 },
            },
          },
        ])
        .toArray();

      const avgRating = ratingResult.length > 0 ? parseFloat(ratingResult[0].avgRating.toFixed(1)) : 0;
      const totalReviews = ratingResult.length > 0 ? ratingResult[0].totalReviews : 0;

      // 5. Recent Requests - bookings assigned to this engineer (any active status)
      const recentRequests = await bookingsCollection
        .find({
          engineerId: engineer.id,
          status: { $in: ['awaiting_engineer', 'confirmed', 'in-progress', 'pending'] },
        })
        .sort({ createdAt: -1 })
        .limit(10)
        .toArray();

      // Populate service details for recent requests
      for (const booking of recentRequests) {
        const service = await servicesCollection.findOne({ id: booking.serviceId });
        booking.service = service;
      }

      // 6. Service Breakdown - Completed jobs by service category
      const serviceBreakdown = await bookingsCollection
        .aggregate([
          {
            $match: {
              engineerId: engineer.id,
              status: 'completed',
            },
          },
          {
            $group: {
              _id: '$serviceId',
              count: { $sum: 1 },
            },
          },
        ])
        .toArray();

      // Get service names and categories
      const breakdownWithDetails = await Promise.all(
        serviceBreakdown.map(async (item: any) => {
          const service = await servicesCollection.findOne({ id: item._id });
          return {
            serviceId: item._id,
            serviceName: service?.name || 'Unknown',
            categoryId: service?.categoryId || null,
            count: item.count,
          };
        })
      );

      // Group by category
      const categoryBreakdown: Record<string, { categoryId: string; count: number; services: any[] }> = {};

      for (const item of breakdownWithDetails) {
        if (item.categoryId) {
          if (!categoryBreakdown[item.categoryId]) {
            categoryBreakdown[item.categoryId] = {
              categoryId: item.categoryId,
              count: 0,
              services: [],
            };
          }
          categoryBreakdown[item.categoryId].count += item.count;
          categoryBreakdown[item.categoryId].services.push({
            serviceId: item.serviceId,
            serviceName: item.serviceName,
            count: item.count,
          });
        }
      }

      // Get category names
      const categoriesCollection = db.collection('categories');
      const categoryBreakdownArray = await Promise.all(
        Object.values(categoryBreakdown).map(async (item) => {
          const category = await categoriesCollection.findOne({ id: item.categoryId });
          return {
            categoryId: item.categoryId,
            categoryName: category?.name || 'Unknown',
            count: item.count,
            percentage: completedJobs > 0 ? parseFloat(((item.count / completedJobs) * 100).toFixed(1)) : 0,
            services: item.services,
          };
        })
      );

      logger.info({ engineerId: engineer.id, userId: user.id }, 'Fetched engineer dashboard');

      return ResponseHelper.ok(c, {
        profile: {
          verificationStatus: engineer.verificationStatus,
          isActive: engineer.isActive,
          adminNote: engineer.adminNote || null,
          approvedAt: engineer.approvedAt || null,
          rejectedAt: engineer.rejectedAt || null,
        },
        stats: {
          totalEarnings,
          completedJobs,
          activeRequests,
          avgRating,
          totalReviews,
        },
        recentRequests,
        serviceBreakdown: categoryBreakdownArray,
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching engineer dashboard');
      return ResponseHelper.serverError(c, 'Failed to fetch dashboard');
    }
  }
}
