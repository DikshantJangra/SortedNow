import { Resend } from 'resend';
import { logger } from '../logger.js';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  logger.info({ to, subject }, '📧 Attempting to send email');
  logger.info({ 
    apiKeySet: !!process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM 
  }, '📧 Email configuration');
  
  try {
    const data = await resend.emails.send({
      from: process.env.EMAIL_FROM || 'onboarding@resend.dev',
      to,
      subject,
      html,
    });

    logger.info({ data }, '✅ Email sent successfully');
    return { success: true, data };
  } catch (error) {
    logger.error({ error }, '❌ Error sending email');
    return { success: false, error };
  }
}
