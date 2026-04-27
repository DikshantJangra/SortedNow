import { getDB } from './index.js';
import { logger } from '../lib/logger.js';
import { getAuth } from '../controllers/auth/better-auth.js';

export async function seedAdmin() {
  try {
    const db = await getDB();
    const usersCollection = db.collection('user');

    // Check if any admin user already exists by role
    const existingAdmin = await usersCollection.findOne({ role: 'admin' });

    if (existingAdmin) {
      logger.info('Admin user already exists, skipping seed');
      return;
    }

    const auth = await getAuth();

    // Create admin user using Better Auth signUp
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
    const adminName = process.env.ADMIN_NAME || 'Admin User';

    await auth.api.signUpEmail({
      body: {
        email: adminEmail,
        password: adminPassword,
        name: adminName,
      },
    } as any);

    // Update user role to admin and verify email
    await usersCollection.updateOne(
      { email: adminEmail },
      { 
        $set: { 
          role: 'admin',
          emailVerified: true,
          updatedAt: new Date(),
        } 
      }
    );

    logger.info({ email: adminEmail }, '✅ Admin user created successfully');
    logger.info('⚠️  Default credentials - Email: ' + adminEmail + ', Password: ' + adminPassword);
    logger.info('⚠️  Please change the admin password after first login!');
  } catch (error: any) {
    logger.error({ error: error.message }, '❌ Failed to seed admin user');
  }
}
