import { BrevoClient } from '@getbrevo/brevo';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const client = new BrevoClient({
  apiKey: process.env.BREVO_API_KEY || '',
});

async function testBrevoEmailService() {
  console.log('🧪 Testing Brevo Email Service\n');
  console.log('=' .repeat(60));
  console.log(`API Key: ${process.env.BREVO_API_KEY?.substring(0, 20)}...`);
  console.log(`From: ${process.env.EMAIL_FROM}`);
  console.log(`From Name: ${process.env.EMAIL_FROM_NAME}`);
  console.log('=' .repeat(60));

  // Test 1: Simple HTML Email to fnow4554@gmail.com
  console.log('\n📧 Test 1: Sending simple HTML email to fnow4554@gmail.com...');
  try {
    const result1 = await client.transactionalEmails.sendTransacEmail({
      sender: {
        email: process.env.EMAIL_FROM || 'fnow4554@gmail.com',
        name: process.env.EMAIL_FROM_NAME || 'Electrical & Plumbing Services',
      },
      to: [{ email: 'Dikshantademkisho@gmail.com', name: 'Recipient 1' }],
      subject: 'Test Email 1 - Simple HTML',
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
        </head>
        <body style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4;">
          <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px;">
            <h1 style="color: #667eea;">Hello from Brevo! 👋</h1>
            <p style="font-size: 16px; color: #333;">This is a simple test email to verify the Brevo integration.</p>
            <p style="font-size: 14px; color: #666;">Sent at: ${new Date().toLocaleString()}</p>
            <div style="margin-top: 30px; padding: 15px; background-color: #f0f7ff; border-left: 4px solid #667eea;">
              <p style="margin: 0; color: #333;"><strong>✅ Test 1 Complete</strong></p>
            </div>
          </div>
        </body>
        </html>
      `,
    });

    console.log('✅ Test 1 PASSED: Email sent successfully');
    console.log('   Message ID:', result1.messageId);
  } catch (error: any) {
    console.log('❌ Test 1 FAILED');
    if (error.statusCode) {
      console.log('   Status Code:', error.statusCode);
      console.log('   Error:', error.body?.message || error.message);
    } else {
      console.log('   Error:', error.message);
    }
  }

  // Wait 2 seconds between emails
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Test 2: Email to a.stranger.you.know.149@gmail.com
  console.log('\n📧 Test 2: Sending email to a.stranger.you.know.149@gmail.com...');
  try {
    const result2 = await client.transactionalEmails.sendTransacEmail({
      sender: {
        email: process.env.EMAIL_FROM || 'fnow4554@gmail.com',
        name: process.env.EMAIL_FROM_NAME || 'Electrical & Plumbing Services',
      },
      to: [{ email: 'a.stranger.you.know.149@gmail.com', name: 'Recipient 2' }],
      subject: 'Test Email 2 - Verification Template',
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
        </head>
        <body style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4;">
          <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px;">
            <h1 style="color: #764ba2;">Verify Your Email 📧</h1>
            <p style="font-size: 16px; color: #333;">Hi there!</p>
            <p style="font-size: 16px; color: #333;">Thank you for signing up for Electrical and Plumbing Services!</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="http://localhost:3000/verify-email?token=test-token-123" 
                 style="display: inline-block; padding: 14px 40px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">
                Verify Email Address
              </a>
            </div>
            <p style="font-size: 14px; color: #666;">Or copy this link: http://localhost:3000/verify-email?token=test-token-123</p>
            <div style="margin-top: 30px; padding: 15px; background-color: #f0f7ff; border-left: 4px solid #764ba2;">
              <p style="margin: 0; color: #333;"><strong>✅ Test 2 Complete</strong></p>
            </div>
          </div>
        </body>
        </html>
      `,
    });

    console.log('✅ Test 2 PASSED: Email sent successfully');
    console.log('   Message ID:', result2.messageId);
  } catch (error: any) {
    console.log('❌ Test 2 FAILED');
    if (error.statusCode) {
      console.log('   Status Code:', error.statusCode);
      console.log('   Error:', error.body?.message || error.message);
    } else {
      console.log('   Error:', error.message);
    }
  }

  // Wait 2 seconds between emails
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Test 3: Email back to fnow4554@gmail.com with password reset template
  console.log('\n📧 Test 3: Sending password reset email to fnow4554@gmail.com...');
  try {
    const result3 = await client.transactionalEmails.sendTransacEmail({
      sender: {
        email: process.env.EMAIL_FROM || 'fnow4554@gmail.com',
        name: process.env.EMAIL_FROM_NAME || 'Electrical & Plumbing Services',
      },
      to: [{ email: 'fnow4554@gmail.com', name: 'Test User' }],
      subject: 'Test Email 3 - Reset Your Password',
      htmlContent: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
        </head>
        <body style="font-family: Arial, sans-serif; padding: 20px; background-color: #f4f4f4;">
          <div style="max-width: 600px; margin: 0 auto; background-color: white; padding: 30px; border-radius: 8px;">
            <h1 style="color: #f5576c;">Reset Your Password 🔐</h1>
            <p style="font-size: 16px; color: #333;">Hi Test User,</p>
            <p style="font-size: 16px; color: #333;">We received a request to reset your password. Click the button below to create a new password.</p>
            <div style="text-align: center; margin: 30px 0;">
              <a href="http://localhost:3000/reset-password?token=reset-token-456" 
                 style="display: inline-block; padding: 14px 40px; background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">
                Reset Password
              </a>
            </div>
            <p style="font-size: 14px; color: #666;">This link will expire in 1 hour for security reasons.</p>
            <p style="font-size: 13px; color: #999;">If you didn't request a password reset, you can safely ignore this email.</p>
            <div style="margin-top: 30px; padding: 15px; background-color: #fff0f0; border-left: 4px solid #f5576c;">
              <p style="margin: 0; color: #333;"><strong>✅ Test 3 Complete</strong></p>
            </div>
          </div>
        </body>
        </html>
      `,
    });

    console.log('✅ Test 3 PASSED: Email sent successfully');
    console.log('   Message ID:', result3.messageId);
  } catch (error: any) {
    console.log('❌ Test 3 FAILED');
    if (error.statusCode) {
      console.log('   Status Code:', error.statusCode);
      console.log('   Error:', error.body?.message || error.message);
    } else {
      console.log('   Error:', error.message);
    }
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('🎯 Test Summary');
  console.log('='.repeat(60));
  console.log('\n📬 Check your inbox at:');
  console.log('  ✉️  fnow4554@gmail.com (Test 1 & Test 3)');
  console.log('  ✉️  a.stranger.you.know.149@gmail.com (Test 2)');
  console.log('\n💡 Tips:');
  console.log('  - Check spam/junk folder if emails are not in inbox');
  console.log('  - It may take a few seconds for emails to arrive');
  console.log('  - Verify sender email is whitelisted in Brevo dashboard');
  console.log('\n⚠️  Important: Make sure your IP address is whitelisted:');
  console.log('   https://app.brevo.com/security/authorised_ips');
  console.log('\n✅ All tests completed!\n');
}

// Run tests
testBrevoEmailService().catch(console.error);
