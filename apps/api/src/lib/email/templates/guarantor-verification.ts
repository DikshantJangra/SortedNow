export function getGuarantorVerificationEmailTemplate(
    engineerName: string,
    guarantorName: string,
    verificationLink: string
): string {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Guarantor Verification</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #f8f9fa; padding: 20px; border-radius: 10px;">
    <h2 style="color: #2c3e50; margin-bottom: 20px;">Guarantor Verification Request</h2>
    
    <p>Dear ${guarantorName},</p>
    
    <p><strong>${engineerName}</strong> has listed you as a guarantor for their professional registration on our platform.</p>
    
    <p>To verify that you agree to be a guarantor for ${engineerName}, please click the button below:</p>
    
    <div style="text-align: center; margin: 30px 0;">
      <a href="${verificationLink}" 
         style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
        Verify as Guarantor
      </a>
    </div>
    
    <p style="color: #666; font-size: 14px;">
      Or copy and paste this link into your browser:<br>
      <a href="${verificationLink}" style="color: #007bff; word-break: break-all;">${verificationLink}</a>
    </p>
    
    <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd;">
      <p style="color: #666; font-size: 12px; margin: 0;">
        If you did not expect this email or do not wish to be a guarantor, you can safely ignore this message.
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

export function getEngineerActivationEmailTemplate(
    engineerName: string,
    adminNote: string
): string {
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Account Activated</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background-color: #f8f9fa; padding: 20px; border-radius: 10px;">
    <h2 style="color: #28a745; margin-bottom: 20px;">🎉 Your Account Has Been Activated!</h2>
    
    <p>Dear ${engineerName},</p>
    
    <p>Great news! Your professional account has been verified and activated. You now have full access to our platform.</p>
    
    ${adminNote ? `
    <div style="background-color: #e7f3ff; padding: 15px; border-left: 4px solid #007bff; margin: 20px 0;">
      <p style="margin: 0; font-weight: bold;">Admin Note:</p>
      <p style="margin: 5px 0 0 0;">${adminNote}</p>
    </div>
    ` : ''}
    
    <p>You can now:</p>
    <ul>
      <li>Receive job requests from customers</li>
      <li>Manage your bookings</li>
      <li>Update your profile and services</li>
      <li>Withdraw earnings to your verified bank account</li>
    </ul>
    
    <div style="text-align: center; margin: 30px 0;">
      <a href="${process.env.FRONTEND_URL || 'https://sortednow.com'}/engineer/dashboard" 
         style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
        Go to Dashboard
      </a>
    </div>
    
    <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd;">
      <p style="color: #666; font-size: 12px; margin: 0;">
        Welcome to our professional community! We're excited to have you on board.
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();
}
