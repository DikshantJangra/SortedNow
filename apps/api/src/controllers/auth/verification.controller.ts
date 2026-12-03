import { randomInt } from 'node:crypto';
import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';

export class EmailVerificationController {
    // Generate 6-digit code
    private static generateCode(): string {
        return randomInt(100000, 1000000).toString();
    }

    // Verify email with 6-digit code using userId from session
    static async verifyEmailWithCode(c: Context) {
        try {
            const body = await c.req.json();
            const { code } = body;

            // Get user from session
            const user = c.get('user');
            if (!user) {
                return ResponseHelper.unauthorized(c, 'Please sign in to verify your email');
            }

            // Handle both Better Auth users (with 'id') and legacy users (with '_id' only)
            const userId = user.id || (user._id ? user._id.toString() : null);

            if (!userId) {
                return ResponseHelper.unauthorized(c, 'Invalid user session');
            }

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

            // Find user by id field first, then try _id if not found
            let userRecord = await usersCollection.findOne({ id: userId });

            if (!userRecord) {
                logger.info({ userId }, 'User not found by id field, trying _id');
                if (user._id) {
                     userRecord = await usersCollection.findOne({ _id: user._id });
                }
            }

            if (!userRecord) {
                logger.info({ userId, user_id: user._id }, 'User lookup result: userFound: false');
                return ResponseHelper.notFound(c, 'User not found');
            }
            logger.info({ userId: userRecord.id }, 'User lookup result: userFound: true');

            // Check if already verified
            if (userRecord.emailVerified) {
                return ResponseHelper.badRequest(c, 'Email already verified');
            }

            // At most 5 guesses per issued code
            const attempt = await verificationCodesCollection.findOneAndUpdate(
                { userId: userId },
                { $inc: { attempts: 1 } },
                { returnDocument: 'after' }
            );
            if (attempt && attempt.attempts > 5) {
                await verificationCodesCollection.deleteMany({ userId: userId });
                return ResponseHelper.badRequest(c, 'Too many attempts. Please request a new code.');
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

            // Verify user email - update by id or _id depending on what exists
            const updateQuery = userRecord.id ? { id: userRecord.id } : { _id: userRecord._id };
            await usersCollection.updateOne(
                updateQuery,
                {
                    $set: {
                        emailVerified: true,
                        updatedAt: new Date(),
                    },
                }
            );

            // Delete verification code
            await verificationCodesCollection.deleteOne({ userId: userId });

            logger.info({ userId }, 'Email verified successfully with code');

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
            if (!user) {
                return ResponseHelper.unauthorized(c, 'Please sign in to resend verification code');
            }

            // Handle both Better Auth users (with 'id') and legacy users (with '_id')
            const userId = user.id || (user._id ? user._id.toString() : null);

            if (!userId) {
                return ResponseHelper.unauthorized(c, 'Invalid user session');
            }

            const db = await getDB();
            const usersCollection = db.collection('user');
            const verificationCodesCollection = db.collection('verification_codes');

            // Find user by id field first, then try _id if not found
            let userRecord = await usersCollection.findOne({ id: userId });

            if (!userRecord) {
                logger.info({ userId }, 'User not found by id field, trying _id');
                if (user._id) {
                     userRecord = await usersCollection.findOne({ _id: user._id });
                }
            }

            if (!userRecord) {
                logger.info({ userId, user_id: user._id }, 'User lookup result: userFound: false');
                return ResponseHelper.notFound(c, 'User not found');
            }
            logger.info({ userId: userRecord.id }, 'User lookup result: userFound: true');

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

            logger.info({ userId }, 'Verification code resent');

            return ResponseHelper.ok(c, null, 'Verification code sent to your email');
        } catch (error: any) {
            logger.error({ error }, 'Error resending verification code');
            return ResponseHelper.serverError(c, 'Failed to resend verification code');
        }
    }
}
