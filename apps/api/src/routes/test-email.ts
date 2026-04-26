import { Hono } from 'hono';
import { sendEmail } from '../lib/email/resend.js';
import { getVerificationEmailTemplate } from '../lib/email/templates/verification.js';
import { logger } from '../lib/logger.js';

export const testEmailRoutes = new Hono();

// Test email endpoint
testEmailRoutes.post('/send-test-email', async (c) => {
  const { email, name } = await c.req.json();
  
  logger.info({ email, name }, 'Testing email send');
  
  const testUrl = 'http://localhost:3000/verify?token=test123';
  const html = getVerificationEmailTemplate(testUrl, name || 'User');
  
  const result = await sendEmail({
    to: email,
    subject: 'Test Email - Verify your email address',
    html,
  });
  
  return c.json(result);
});
