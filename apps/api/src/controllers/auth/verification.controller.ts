import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';

export class EmailVerificationController {
    // Generate 6-digit code
    private static generateCode(): string {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    // Verify email with 6-digit code using userId from session
    static async verifyEmailWithCode(c: Context) {
        try {
            const body = await c.req.json();
            const { code } = body;

            // Get user from session
            const user = c.get('user');
            if (!user || !user._id) {
                return ResponseHelper.unauthorized(c, 'Please sign in to verify your email');
            }

            const userId = user._id;

            const validationError = ResponseHelper.validateRequired({ code }, ['code']);
            if (validationError) {
                return ResponseHelper.badRequest(c, validationError);
            }

            const normalizedCode = code.toUpperCase().trim();

            if (normalizedCode.length !== 6) {
                return ResponseHelper.badRequest(c, 'Verification code must be 6 characters');
            }

            const db = await getDB();
            const usersCollection = db.collection('user');
            const verificationCodesCollection = db.collection('verification_codes');

            // Find user by ID
            const userRecord = await usersCollection.findOne({ _id: userId });

            if (!userRecord) {
                return ResponseHelper.notFound(c, 'User not found');
            }

            // Check if already verified
            if (userRecord.emailVerified) {
                return ResponseHelper.badRequest(c, 'Email already verified');
            }

            // Find verification code by userId
            const verificationRecord = await verificationCodesCollection.findOne({
                userId: userId,
                code: normalizedCode,
            });

            if (!verificationRecord) {
                return ResponseHelper.badRequest(c, 'Invalid verification code');
            }

            // Check if expired (10 minutes)
            if (new Date() > verificationRecord.expiresAt) {
                await verificationCodesCollection.deleteOne({ userId: userId });
                return ResponseHelper.badRequest(c, 'Verification code has expired. Please request a new one.');
            }

            // Verify user email
            await usersCollection.updateOne(
                { id: userId },
                {
                    $set: {
                        emailVerified: true,
                        updatedAt: new Date(),
                    },
                }
            );

            // Delete verification code
            await verificationCodesCollection.deleteOne({ userId: userId });

            logger.info({ userId, code: normalizedCode }, 'Email verified successfully with code');

            return ResponseHelper.ok(c, null, 'Email verified successfully');
        } catch (error: any) {
            logger.error({ error }, 'Error verifying email with code');
            return ResponseHelper.serverError(c, 'Failed to verify email');
        }
    }

    // Resend verification code using userId from session
    static async resendVerificationCode(c: Context) {
        try {
            // Get user from session
            const user = c.get('user');
            if (!user || !user._id) {
                return ResponseHelper.unauthorized(c, 'Please sign in to resend verification code');
            }

            const userId = user._id;

            const db = await getDB();
            const usersCollection = db.collection('user');
            const verificationCodesCollection = db.collection('verification_codes');

            // Find user by ID
            const userRecord = await usersCollection.findOne({ _id: userId });

            if (!userRecord) {
                return ResponseHelper.notFound(c, 'User not found');
            }

            // Check if already verified
            if (userRecord.emailVerified) {
                return ResponseHelper.badRequest(c, 'Email already verified');
            }

            // Generate new code
            const code = EmailVerificationController.generateCode();
            const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

            // Delete old codes
            await verificationCodesCollection.deleteMany({ userId: userId });

            // Store new code
            await verificationCodesCollection.insertOne({
                userId: userId,
                email: userRecord.email,
                code,
                expiresAt,
                createdAt: new Date(),
            });

            // Send email with code
            const { sendEmail } = await import('../../lib/email/brevo.js');
            const { getVerificationEmailTemplate } = await import('../../lib/email/templates/verification.js');

            const html = getVerificationEmailTemplate(code, userRecord.name);
            await sendEmail({
                to: userRecord.email,
                subject: 'Your Verification Code',
                html,
            });

            logger.info({ userId, code }, 'Verification code resent');

            return ResponseHelper.ok(c, null, 'Verification code sent to your email');
        } catch (error: any) {
            logger.error({ error }, 'Error resending verification code');
            return ResponseHelper.serverError(c, 'Failed to resend verification code');
        }
    }
}
