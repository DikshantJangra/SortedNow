import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';
import { escapeHtml } from '../../lib/security.js';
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
                return c.html(errorPage('Invalid Link', 'This verification link is invalid or does not exist.'), 404);
            }

            if (verification.verified) {
                return c.html(alreadyVerifiedPage(verification.engineerName), 200);
            }

            // Check if expired
            if (new Date() > new Date(verification.expiresAt)) {
                return c.html(errorPage('Link Expired', 'This verification link has expired. Please contact the engineer to resend a new one.'), 400);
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
            const updateResult = await engineersCollection.updateOne(
                { id: verification.engineerId },
                {
                    $set: {
                        guarantorVerification: {
                            verified: true,
                            verifiedAt: new Date(),
                        },
                        updatedAt: new Date(),
                    },
                }
            );

            logger.info({
                engineerId: verification.engineerId,
                matchedCount: updateResult.matchedCount,
                modifiedCount: updateResult.modifiedCount,
                guarantorEmail: verification.guarantorEmail.substring(0, 3) + '***',
            }, 'Guarantor verified successfully');

            return c.html(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Guarantor Verified</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f0f4f8;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      background: white;
      border-radius: 16px;
      padding: 48px 40px;
      max-width: 480px;
      width: 100%;
      text-align: center;
      box-shadow: 0 4px 24px rgba(0,0,0,0.08);
    }
    .icon {
      width: 80px;
      height: 80px;
      background: #e8f5e9;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 0 auto 24px;
      font-size: 40px;
    }
    h1 {
      color: #1a1a2e;
      font-size: 24px;
      font-weight: 700;
      margin-bottom: 12px;
    }
    .subtitle {
      color: #666;
      font-size: 15px;
      line-height: 1.6;
      margin-bottom: 24px;
    }
    .name-badge {
      background: #f0f4f8;
      border-radius: 8px;
      padding: 12px 20px;
      display: inline-block;
      color: #1a1a2e;
      font-weight: 600;
      font-size: 16px;
      margin-bottom: 28px;
    }
    .divider {
      border: none;
      border-top: 1px solid #eee;
      margin: 24px 0;
    }
    .note {
      color: #999;
      font-size: 13px;
      line-height: 1.5;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: #e8f5e9;
      color: #2e7d32;
      font-size: 13px;
      font-weight: 600;
      padding: 6px 14px;
      border-radius: 20px;
      margin-bottom: 20px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">✅</div>
    <div class="badge">✓ Verified Successfully</div>
    <h1>Guarantor Verification Complete</h1>
    <p class="subtitle">
      You have successfully verified as a guarantor for:
    </p>
    <div class="name-badge">👤 ${escapeHtml(verification.engineerName)}</div>
    <p class="subtitle">
      Their registration is now one step closer to being approved by our admin team.
    </p>
    <hr class="divider">
    <p class="note">
      You can safely close this page. No further action is required from you.
    </p>
  </div>
</body>
</html>
            `, 200);
        } catch (error) {
            logger.error({ error }, 'Error verifying guarantor');
            return c.html(errorPage('Something Went Wrong', 'An unexpected error occurred. Please try again later.'), 500);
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

// HTML page helpers
function basePage(icon: string, badgeColor: string, badgeText: string, title: string, body: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f0f4f8;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      background: white;
      border-radius: 16px;
      padding: 48px 40px;
      max-width: 480px;
      width: 100%;
      text-align: center;
      box-shadow: 0 4px 24px rgba(0,0,0,0.08);
    }
    .icon { font-size: 56px; margin-bottom: 20px; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: ${badgeColor}22;
      color: ${badgeColor};
      font-size: 13px;
      font-weight: 600;
      padding: 6px 14px;
      border-radius: 20px;
      margin-bottom: 20px;
    }
    h1 { color: #1a1a2e; font-size: 22px; font-weight: 700; margin-bottom: 12px; }
    .subtitle { color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px; }
    .name-badge {
      background: #f0f4f8;
      border-radius: 8px;
      padding: 12px 20px;
      display: inline-block;
      color: #1a1a2e;
      font-weight: 600;
      font-size: 16px;
      margin-bottom: 24px;
    }
    hr { border: none; border-top: 1px solid #eee; margin: 20px 0; }
    .note { color: #999; font-size: 13px; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${icon}</div>
    <div class="badge">${badgeText}</div>
    <h1>${title}</h1>
    ${body}
    <hr>
    <p class="note">You can safely close this page.</p>
  </div>
</body>
</html>`;
}

function alreadyVerifiedPage(engineerName: string): string {
    return basePage(
        '✅', '#2e7d32', '✓ Already Verified',
        'Already Verified',
        `<p class="subtitle">You have already verified as a guarantor for:</p>
         <div class="name-badge">👤 ${escapeHtml(engineerName)}</div>
         <p class="subtitle">No further action is needed.</p>`
    );
}

function errorPage(title: string, message: string): string {
    return basePage(
        '❌', '#c62828', '✗ Verification Failed',
        title,
        `<p class="subtitle">${message}</p>`
    );
}
