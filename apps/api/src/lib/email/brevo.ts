import { BrevoClient } from '@getbrevo/brevo';
import { logger } from '../logger.js';

const client = new BrevoClient({
  apiKey: process.env.BREVO_API_KEY || '',
});

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<any> {
  logger.info({ to, subject }, '📧 Attempting to send email');
  try {
    const result = await client.transactionalEmails.sendTransacEmail({
      sender: {
        email: process.env.EMAIL_FROM || 'noreply@yourdomain.com',
        name: process.env.EMAIL_FROM_NAME,
      },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    });

    logger.info({ data: result }, '✅ Email sent successfully');
    return { success: true, data: result };
  } catch (error) {
    logger.error({ error }, '❌ Error sending email');
    return { success: false, error };
  }
}
