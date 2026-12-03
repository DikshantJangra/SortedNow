import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';
import { sendEmail } from '../../lib/email/brevo.js';
import { getEngineerActivationEmailTemplate } from '../../lib/email/templates/guarantor-verification.js';
import { NotificationController } from '../notification.controller.js';

export class EngineerAdminController {
    // Admin: Get pending engineer verifications
    static async getPendingVerifications(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            // Check if user is admin
            if (user.role !== 'admin') {
                return ResponseHelper.forbidden(c, 'Only admins can view pending verifications');
            }

            const page = parseInt(c.req.query('page') || '1');
            const limit = parseInt(c.req.query('limit') || '20');
            const skip = (page - 1) * limit;

            const db = await getDB();
            const engineersCollection = db.collection('engineers');
            const usersCollection = db.collection('user');

            // Get engineers with pending verification status
            const pendingEngineers = await engineersCollection
                .find({
                    verificationStatus: 'pending',
                    isActive: false
                })
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .toArray();

            const total = await engineersCollection.countDocuments({
                verificationStatus: 'pending',
                isActive: false
            });

            // Enrich with user details and guarantor information
            const enrichedEngineers = await Promise.all(
                pendingEngineers.map(async (engineer) => {
                    const userDetails = await usersCollection.findOne({ id: engineer.userId });
                    return {
                        ...engineer,
                        user: {
                            id: userDetails?.id,
                            name: userDetails?.name,
                            email: userDetails?.email,
                            phone: userDetails?.phone,
                        },
                        guarantor: engineer.guarantor || {
                            name: 'N/A',
                            phone: 'N/A',
                            email: 'N/A',
                            relationship: 'N/A',
                            placeOfWork: 'N/A',
                        },
                    };
                })
            );

            logger.info({
                adminId: user.id,
                count: enrichedEngineers.length,
                page,
                limit
            }, 'Admin fetched pending engineer verifications');

            return ResponseHelper.paginated(c, enrichedEngineers, {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            });
        } catch (error) {
            logger.error({ error }, 'Error fetching pending verifications');
            return ResponseHelper.serverError(c, 'Failed to fetch pending verifications');
        }
    }

    // Admin: Approve engineer verification
    static async approveEngineer(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            // Check if user is admin
            if (user.role !== 'admin') {
                return ResponseHelper.forbidden(c, 'Only admins can approve engineers');
            }

            const { engineerId } = c.req.param();
            const body = await c.req.json();
            const { note } = body;

            const db = await getDB();
            const engineersCollection = db.collection('engineers');

            // Find engineer
            const engineer = await engineersCollection.findOne({ id: engineerId });

            if (!engineer) {
                return ResponseHelper.notFound(c, 'Engineer not found');
            }

            if (engineer.verificationStatus !== 'pending') {
                // If already approved but isVerified is false (stale record), fix it
                if (engineer.verificationStatus === 'approved' && !engineer.isVerified) {
                    await engineersCollection.updateOne(
                        { id: engineerId },
                        { $set: { isVerified: true, isActive: true, updatedAt: new Date() } }
                    );
                    return ResponseHelper.ok(c, { message: 'Engineer verification status corrected', engineerId });
                }
                return ResponseHelper.badRequest(c, `Engineer is already ${engineer.verificationStatus}`);
            }
            if (!engineer.guarantorVerification || !engineer.guarantorVerification.verified) {
                return ResponseHelper.badRequest(
                    c,
                    'Cannot approve engineer until guarantor email is verified. Please ask the engineer to ensure their guarantor has verified their email.'
                );
            }

            // Approve engineer
            await engineersCollection.updateOne(
                { id: engineerId },
                {
                    $set: {
                        verificationStatus: 'approved',
                        isActive: true,
                        isVerified: true,
                        adminNote: note || 'Your registration has been approved',
                        approvedBy: user.id,
                        approvedAt: new Date(),
                        updatedAt: new Date(),
                    },
                }
            );

            // Send activation email to engineer
            const usersCollection = db.collection('user');
            const engineerUser = await usersCollection.findOne({ id: engineer.userId });

            if (engineerUser && engineerUser.email) {
                const emailTemplate = getEngineerActivationEmailTemplate(
                    engineer.name,
                    note || 'Your registration has been approved'
                );

                await sendEmail({
                    to: engineerUser.email,
                    subject: '🎉 Your Professional Account Has Been Activated!',
                    html: emailTemplate,
                });

                logger.info({
                    engineerId,
                    engineerEmail: engineerUser.email.substring(0, 3) + '***',
                }, 'Activation email sent to engineer');
            }

            logger.info({
                adminId: user.id,
                engineerId,
                note
            }, 'Admin approved engineer registration');

            // Send in-app notification to engineer
            await NotificationController.createNotification({
                userId: engineer.userId,
                type: 'account_verified',
                title: '🎉 Account Approved!',
                message: note || 'Your professional registration has been approved. You now have full access to the platform.',
                relatedId: engineerId,
                relatedType: 'engineer',
                actionUrl: '/engineer/dashboard',
            });

            return ResponseHelper.ok(c, {
                message: 'Engineer approved successfully',
                engineerId,
            });
        } catch (error) {
            logger.error({ error }, 'Error approving engineer');
            return ResponseHelper.serverError(c, 'Failed to approve engineer');
        }
    }

    // Admin: Reject engineer verification
    static async rejectEngineer(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            // Check if user is admin
            if (user.role !== 'admin') {
                return ResponseHelper.forbidden(c, 'Only admins can reject engineers');
            }

            const { engineerId } = c.req.param();
            const body = await c.req.json();
            const { note } = body;

            // Validate rejection note is provided
            if (!note || note.trim() === '') {
                return ResponseHelper.badRequest(c, 'Rejection note is required');
            }

            const db = await getDB();
            const engineersCollection = db.collection('engineers');

            // Find engineer
            const engineer = await engineersCollection.findOne({ id: engineerId });

            if (!engineer) {
                return ResponseHelper.notFound(c, 'Engineer not found');
            }

            if (engineer.verificationStatus !== 'pending') {
                return ResponseHelper.badRequest(c, `Engineer is already ${engineer.verificationStatus}`);
            }

            // Reject engineer
            await engineersCollection.updateOne(
                { id: engineerId },
                {
                    $set: {
                        verificationStatus: 'rejected',
                        isActive: false,
                        isVerified: false,
                        adminNote: note,
                        rejectedBy: user.id,
                        rejectedAt: new Date(),
                        updatedAt: new Date(),
                    },
                }
            );

            logger.info({
                adminId: user.id,
                engineerId,
                note
            }, 'Admin rejected engineer registration');

            // Send in-app notification to engineer
            await NotificationController.createNotification({
                userId: engineer.userId,
                type: 'account_rejected',
                title: '❌ Registration Rejected',
                message: `Your professional registration was not approved. Reason: ${note}`,
                relatedId: engineerId,
                relatedType: 'engineer',
                actionUrl: '/engineer/complete-profile',
            });

            return ResponseHelper.ok(c, {
                message: 'Engineer registration rejected',
                engineerId,
                note,
            });
        } catch (error) {
            logger.error({ error }, 'Error rejecting engineer');
            return ResponseHelper.serverError(c, 'Failed to reject engineer');
        }
    }
}
