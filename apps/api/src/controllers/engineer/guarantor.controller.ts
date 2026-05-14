import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';
import { sendEmail } from '../../lib/email/brevo.js';
import { getGuarantorVerificationEmailTemplate } from '../../lib/email/templates/guarantor-verification.js';

export class GuarantorController {
    // Send guarantor verification email
    static async sendGuarantorVerification(engineerId: string, guarantorEmail: string, guarantorName: string, engineerName: string) {
        try {
            const db = await getDB();
            const guarantorVerificationsCollection = db.collection('guarantor_verifications');

            // Create verification token
            const verificationToken = crypto.randomUUID();
            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + 72); // 72 hours expiry

            // Store verification record
            await guarantorVerificationsCollection.insertOne({
                engineerId,
                guarantorEmail,
                guarantorName,
                engineerName,
                token: verificationToken,
                verified: false,
                createdAt: new Date(),
                expiresAt,
            });

            // Send verification email
            const verificationLink = `${process.env.API_URL || 'http://localhost:3000'}/api/guarantor/verify/${verificationToken}`;
            const emailTemplate = getGuarantorVerificationEmailTemplate(engineerName, guarantorName, verificationLink);

            await sendEmail({
                to: guarantorEmail,
                subject: `Guarantor Verification Request from ${engineerName}`,
                html: emailTemplate,
            });

            logger.info({
                engineerId,
                guarantorEmail: guarantorEmail.substring(0, 3) + '***',
            }, 'Guarantor verification email sent');

            return true;
        } catch (error) {
            logger.error({ error, engineerId }, 'Failed to send guarantor verification email');
            return false;
        }
    }

    // Verify guarantor (public endpoint - no auth required)
    static async verifyGuarantor(c: Context) {
        try {
            const { token } = c.req.param();

            if (!token) {
                return ResponseHelper.badRequest(c, 'Verification token is required');
            }

            const db = await getDB();
            const guarantorVerificationsCollection = db.collection('guarantor_verifications');
            const engineersCollection = db.collection('engineers');

            // Find verification record
            const verification = await guarantorVerificationsCollection.findOne({ token });

            if (!verification) {
                return ResponseHelper.notFound(c, 'Invalid verification token');
            }

            if (verification.verified) {
                return ResponseHelper.badRequest(c, 'This guarantor has already been verified');
            }

            // Check if expired
            if (new Date() > new Date(verification.expiresAt)) {
                return ResponseHelper.badRequest(c, 'Verification link has expired. Please contact the engineer to resend.');
            }

            // Mark as verified
            await guarantorVerificationsCollection.updateOne(
                { token },
                {
                    $set: {
                        verified: true,
                        verifiedAt: new Date(),
                    },
                }
            );

            // Update engineer's guarantor verification status
            await engineersCollection.updateOne(
                { id: verification.engineerId },
                {
                    $set: {
                        'guarantorVerification.verified': true,
                        'guarantorVerification.verifiedAt': new Date(),
                        updatedAt: new Date(),
                    },
                }
            );

            logger.info({
                engineerId: verification.engineerId,
                guarantorEmail: verification.guarantorEmail.substring(0, 3) + '***',
            }, 'Guarantor verified successfully');

            return ResponseHelper.ok(c, {
                message: 'Guarantor verification successful',
                engineerName: verification.engineerName,
            });
        } catch (error) {
            logger.error({ error }, 'Error verifying guarantor');
            return ResponseHelper.serverError(c, 'Failed to verify guarantor');
        }
    }

    // Update guarantor email (authenticated engineer)
    static async updateGuarantorEmail(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            const body = await c.req.json();
            const { guarantorName, guarantorEmail, guarantorPhone, relationship, placeOfWork } = body;

            // Validate required fields
            if (!guarantorName || !guarantorEmail) {
                return ResponseHelper.badRequest(c, 'Guarantor name and email are required');
            }

            const db = await getDB();
            const engineersCollection = db.collection('engineers');

            // Find engineer
            const engineer = await engineersCollection.findOne({ userId: user.id });

            if (!engineer) {
                return ResponseHelper.notFound(c, 'Engineer profile not found');
            }

            // Check if engineer is already approved
            if (engineer.verificationStatus === 'approved') {
                return ResponseHelper.badRequest(c, 'Cannot update guarantor after approval');
            }

            // Update guarantor information
            await engineersCollection.updateOne(
                { userId: user.id },
                {
                    $set: {
                        guarantor: {
                            name: guarantorName,
                            email: guarantorEmail,
                            phone: guarantorPhone || null,
                            relationship: relationship || null,
                            placeOfWork: placeOfWork || null,
                        },
                        'guarantorVerification.verified': false,
                        'guarantorVerification.verifiedAt': null,
                        updatedAt: new Date(),
                    },
                }
            );

            // Send new verification email
            await GuarantorController.sendGuarantorVerification(
                engineer.id,
                guarantorEmail,
                guarantorName,
                engineer.name
            );

            logger.info({
                userId: user.id,
                engineerId: engineer.id,
                newGuarantorEmail: guarantorEmail.substring(0, 3) + '***',
            }, 'Guarantor email updated and verification sent');

            return ResponseHelper.ok(c, {
                message: 'Guarantor information updated. Verification email sent.',
                guarantor: {
                    name: guarantorName,
                    email: guarantorEmail,
                    phone: guarantorPhone,
                    relationship,
                    placeOfWork,
                },
            });
        } catch (error) {
            logger.error({ error }, 'Error updating guarantor email');
            return ResponseHelper.serverError(c, 'Failed to update guarantor information');
        }
    }

    // Resend guarantor verification email (authenticated engineer)
    static async resendGuarantorVerification(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            const db = await getDB();
            const engineersCollection = db.collection('engineers');

            // Find engineer
            const engineer = await engineersCollection.findOne({ userId: user.id });

            if (!engineer) {
                return ResponseHelper.notFound(c, 'Engineer profile not found');
            }

            logger.info({
                userId: user.id,
                engineerId: engineer.id,
                hasGuarantor: !!engineer.guarantor,
                guarantorKeys: engineer.guarantor ? Object.keys(engineer.guarantor) : [],
                guarantorEmail: engineer.guarantor?.email,
                guarantorName: engineer.guarantor?.name,
            }, 'Resend guarantor verification - debug');

            // Support both nested (guarantor.email) and flat (guarantorEmail) storage
            const guarantorEmail = engineer.guarantor?.email || engineer.guarantorEmail;
            const guarantorName = engineer.guarantor?.name || engineer.guarantorName;

            if (!guarantorEmail) {
                // Last resort: check guarantor_verifications collection for existing record
                const lastVerification = await db.collection('guarantor_verifications')
                    .findOne({ engineerId: engineer.id }, { sort: { createdAt: -1 } });

                if (!lastVerification) {
                    return ResponseHelper.badRequest(c, 'No guarantor information found. Please complete your profile with guarantor details first.');
                }

                // Resend using the last known guarantor info
                await GuarantorController.sendGuarantorVerification(
                    engineer.id,
                    lastVerification.guarantorEmail,
                    lastVerification.guarantorName,
                    engineer.name
                );

                logger.info({ userId: user.id, engineerId: engineer.id }, 'Guarantor verification email resent from verifications collection');

                return ResponseHelper.ok(c, { message: 'Verification email sent to guarantor' });
            }

            if (engineer.guarantorVerification?.verified) {
                return ResponseHelper.badRequest(c, 'Guarantor has already been verified');
            }

            // Send verification email
            await GuarantorController.sendGuarantorVerification(
                engineer.id,
                guarantorEmail,
                guarantorName || 'Guarantor',
                engineer.name
            );

            logger.info({
                userId: user.id,
                engineerId: engineer.id,
            }, 'Guarantor verification email resent');

            return ResponseHelper.ok(c, {
                message: 'Verification email sent to guarantor',
            });
        } catch (error) {
            logger.error({ error }, 'Error resending guarantor verification');
            return ResponseHelper.serverError(c, 'Failed to resend verification email');
        }
    }
}
