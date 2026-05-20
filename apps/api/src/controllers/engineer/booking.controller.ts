import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';
import { NotificationController } from '../notification.controller.js';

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

export class EngineerBookingController {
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

            // Populate service, review, and customer details
            const servicesCollection = db.collection('services');
            const categoriesCollection = db.collection('categories');
            const reviewsCollection = db.collection('reviews');
            const usersCollection = db.collection('user');
            for (const booking of bookings) {
                const service = await servicesCollection.findOne({ id: booking.serviceId || booking.serviceIds?.[0] });
                booking.service = service || null;

                // Populate category on service
                if (booking.service?.categoryId) {
                    const category = await categoriesCollection.findOne({ id: booking.service.categoryId });
                    if (category) {
                        booking.service.category = { id: category.id, name: category.name };
                        booking.service.categoryName = category.name;
                    }
                }

                booking.review = await reviewsCollection.findOne({ bookingId: booking.id });

                // Robust customer lookup (handles ObjectId _id)
                if (booking.customerId) {
                    let customer = await usersCollection.findOne({ id: booking.customerId });
                    if (!customer) customer = await usersCollection.findOne({ _id: booking.customerId as any });
                    if (!customer) {
                        try {
                            const { ObjectId } = await import('mongodb');
                            customer = await usersCollection.findOne({ _id: new ObjectId(booking.customerId) });
                        } catch (e) { }
                    }
                    if (customer) {
                        const userObj = {
                            id: customer.id || customer._id?.toString(),
                            name: customer.name,
                            email: customer.email,
                            image: customer.image || null,
                            phone: customer.phone || null,
                        };
                        booking.customer = userObj;
                        booking.user = userObj; // also set as .user for frontend compatibility
                    }
                }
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
            const service = await servicesCollection.findOne({ id: booking.serviceId || booking.serviceIds?.[0] });

            // Populate category on service
            let serviceWithCategory = service;
            if (service?.categoryId) {
                const categoriesCollection = db.collection('categories');
                const category = await categoriesCollection.findOne({ id: service.categoryId });
                if (category) {
                    serviceWithCategory = { ...service, category: { id: category.id, name: category.name }, categoryName: category.name };
                }
            }

            // Populate customer (user) details with robust ObjectId lookup
            let customerUser = null;
            if (booking.customerId) {
                const usersCollection = db.collection('user');
                customerUser = await usersCollection.findOne({ id: booking.customerId });
                if (!customerUser) customerUser = await usersCollection.findOne({ _id: booking.customerId as any });
                if (!customerUser) {
                    try {
                        const { ObjectId } = await import('mongodb');
                        customerUser = await usersCollection.findOne({ _id: new ObjectId(booking.customerId) });
                    } catch (e) { }
                }
            }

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
                service: serviceWithCategory,
                quotation,
                review,
                eta,
                timeline,
                user: customerUser ? {
                    id: customerUser.id || customerUser._id?.toString(),
                    name: customerUser.name,
                    email: customerUser.email,
                    image: customerUser.image || null,
                    phone: customerUser.phone || null,
                } : null,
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

    // Update booking status (authenticated engineer)
    static async updateBookingStatus(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            const bookingId = c.req.param('id');
            const body = await c.req.json();
            const { status } = body;

            const validStatuses = ['confirmed', 'on_the_way', 'arrived', 'in-progress', 'completed', 'cancelled'];
            if (!status || !validStatuses.includes(status)) {
                return ResponseHelper.badRequest(c, `Status must be one of: ${validStatuses.join(', ')}`);
            }

            const db = await getDB();
            const engineersCollection = db.collection('engineers');
            const bookingsCollection = db.collection('bookings');

            // Verify user is an engineer
            const engineer = await engineersCollection.findOne({ userId: user.id, isActive: true });
            if (!engineer) {
                return ResponseHelper.forbidden(c, 'Only engineers can update booking status');
            }

            // Get booking
            const booking = await bookingsCollection.findOne({
                id: bookingId,
                engineerId: engineer.id,
            });

            if (!booking) {
                return ResponseHelper.notFound(c, 'Booking not found or not assigned to you');
            }

            // Update booking status
            await bookingsCollection.updateOne(
                { id: bookingId },
                {
                    $set: {
                        status: status,
                        updatedAt: new Date(),
                    },
                }
            );

            const updatedBooking = await bookingsCollection.findOne({ id: bookingId });

            logger.info({ bookingId, oldStatus: booking.status, newStatus: status }, 'Booking status updated by engineer');

            // Notify customer that engineer updated the status
            let title = 'Booking Status Updated';
            let message = `Your booking status has been updated to ${status}.`;

            if (status === 'on_the_way') {
                title = 'Pro Partner is on the way';
                message = `${engineer.name} is on the way to your location.`;
            } else if (status === 'arrived') {
                title = 'Pro Partner arrived';
                message = `${engineer.name} has arrived at your location.`;
            }

            await NotificationController.createNotification({
                userId: booking.customerId,
                type: 'booking_status_update',
                title: title,
                message: message,
                relatedId: bookingId,
                relatedType: 'booking',
                actionUrl: `/bookings/${bookingId}`,
            });

            return ResponseHelper.ok(c, { booking: updatedBooking }, 'Status updated successfully');
        } catch (error) {
            logger.error({ error }, 'Error updating booking status by engineer');
            return ResponseHelper.serverError(c, 'Failed to update booking status');
        }
    }
}
