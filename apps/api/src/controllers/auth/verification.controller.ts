import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';

export class EmailVerificationController {
    // Verify email with 6-digit code
    static async verifyEmailWithCode(c: Context) {
        try {
            const body = await c.req.json();
            const { code } = body;

            if (!code) {
                return ResponseHelper.badRequest(c, 'Verification code is required');
            }

            const normalizedCode = code.toUpperCase().trim();

            if (normalizedCode.length !== 6) {
                return ResponseHelper.badRequest(c, 'Verification code must be 6 characters');
            }

            const db = await getDB();
            const verificationCollection = db.collection('verification');

            // Find verification record where token ends with this code
            const verificationRecord = await verificationCollection.findOne({
                token: { $regex: `${normalizedCode}$`, $options: 'i' },
                expiresAt: { $gt: new Date() },
            });

            if (!verificationRecord) {
                return ResponseHelper.badRequest(c, 'Invalid or expired verification code');
            }

            // Get the full token
            const fullToken = verificationRecord.token;

            // Use Better Auth's verify endpoint with the full token
            const { getAuth } = await import('./better-auth.js');
            const auth = await getAuth();

            // Call Better Auth's verify endpoint
            const verifyRequest = new Request('http://localhost/api/auth/verify-email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ token: fullToken }),
            });

            const response = await auth.handler(verifyRequest);
            const result: any = await response.json();

            if (response.ok) {
                logger.info({ code: normalizedCode }, 'Email verified successfully with code');
                return ResponseHelper.ok(c, result, 'Email verified successfully');
            } else {
                logger.error({ code: normalizedCode, result }, 'Email verification failed');
                return ResponseHelper.badRequest(c, result.error || 'Verification failed');
            }
        } catch (error: any) {
            logger.error({ error }, 'Error verifying email with code');
            return ResponseHelper.serverError(c, 'Failed to verify email');
        }
    }

    // Resend verification code
    static async resendVerificationCode(c: Context) {
        try {
            const body = await c.req.json();
            const { email } = body;

            if (!email) {
                return ResponseHelper.badRequest(c, 'Email is required');
            }

            const { getAuth } = await import('./better-auth.js');
            const auth = await getAuth();

            // Call Better Auth's resend verification endpoint
            const resendRequest = new Request('http://localhost/api/auth/send-verification-email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ email }),
            });

            const response = await auth.handler(resendRequest);
            const result: any = await response.json();

            if (response.ok) {
                logger.info({ email }, 'Verification code resent');
                return ResponseHelper.ok(c, null, 'Verification code sent to your email');
            } else {
                logger.error({ email, result }, 'Failed to resend verification code');
                return ResponseHelper.badRequest(c, result.error || 'Failed to resend code');
            }
        } catch (error: any) {
            logger.error({ error }, 'Error resending verification code');
            return ResponseHelper.serverError(c, 'Failed to resend verification code');
        }
    }
}
