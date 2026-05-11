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

export async function seedTestUsers() {
  try {
    const db = await getDB();
    const usersCollection = db.collection('user');
    const engineersCollection = db.collection('engineers');
    const walletsCollection = db.collection('wallets');

    const auth = await getAuth();

    // 1. Seed Customer User
    const customerEmail = process.env.TEST_CUSTOMER_EMAIL || 'customer@test.com';
    const customerPassword = process.env.TEST_CUSTOMER_PASSWORD || 'Customer@123';
    
    const existingCustomer = await usersCollection.findOne({ email: customerEmail });
    
    if (!existingCustomer) {
      await auth.api.signUpEmail({
        body: {
          email: customerEmail,
          password: customerPassword,
          name: 'Test Customer',
          phone: '+2348012345678',
        },
      } as any);

      const customer = await usersCollection.findOne({ email: customerEmail });

      if (customer) {
        // Verify email and set role
        await usersCollection.updateOne(
          { email: customerEmail },
          { 
            $set: { 
              role: 'Hire a professional',
              emailVerified: true,
              updatedAt: new Date(),
            } 
          }
        );

        // Create wallet for customer
        const customerWallet = {
          id: crypto.randomUUID(),
          userId: customer.id,
          balance: 100000, // ₦100,000 test balance
          totalDeposits: 100000,
          totalWithdrawals: 0,
          totalSpent: 0,
          currency: 'NGN',
          status: 'active',
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await walletsCollection.insertOne(customerWallet);

        logger.info({ email: customerEmail }, '✅ Test customer user created with wallet');
      }
    } else {
      logger.info('Test customer user already exists');
    }

    // 2. Seed Engineer/Worker User
    const engineerEmail = process.env.TEST_ENGINEER_EMAIL || 'engineer@test.com';
    const engineerPassword = process.env.TEST_ENGINEER_PASSWORD || 'Engineer@123';
    
    const existingEngineer = await usersCollection.findOne({ email: engineerEmail });
    
    if (!existingEngineer) {
      await auth.api.signUpEmail({
        body: {
          email: engineerEmail,
          password: engineerPassword,
          name: 'Test Engineer',
          phone: '+2348087654321',
        },
      } as any);

      const engineer = await usersCollection.findOne({ email: engineerEmail });

      if (engineer) {
        // Verify email and set role
        await usersCollection.updateOne(
          { email: engineerEmail },
          { 
            $set: { 
              role: 'Work as a Professional',
              emailVerified: true,
              updatedAt: new Date(),
            } 
          }
        );

        // Create wallet for engineer
        const engineerWallet = {
          id: crypto.randomUUID(),
          userId: engineer.id,
          balance: 50000, // ₦50,000 test balance
          totalDeposits: 50000,
          totalWithdrawals: 0,
          totalSpent: 0,
          currency: 'NGN',
          status: 'active',
          bankDetails: {
            accountNumber: '0123456789',
            accountName: 'Test Engineer',
            bankName: 'Access Bank',
            bankCode: '044',
            addedAt: new Date(),
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await walletsCollection.insertOne(engineerWallet);

        // Create engineer profile (verified and active)
        const engineerProfile = {
          id: crypto.randomUUID(),
          userId: engineer.id,
          name: 'Test Engineer',
          email: engineerEmail,
          phone: '+2348087654321',
          image: '',
          specialty: 'Electrical',
          yearsOfExperience: 5,
          idType: 'NIN',
          idNumber: '12345678901',
          idDocument: '',
          location: {
            state: 'Lagos',
            city: 'Ikeja',
            address: '123 Test Street',
            latitude: 6.5833,
            longitude: 3.3500,
          },
          bankDetails: {
            accountNumber: '0123456789',
            accountName: 'Test Engineer',
            bankName: 'Access Bank',
            bankCode: '044',
          },
          assignedServices: [], // Will be assigned by admin
          rating: 4.8,
          completedJobs: 25,
          isOnline: true,
          isActive: true,
          isVerified: true,
          verificationStatus: 'approved',
          lastActiveAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        await engineersCollection.insertOne(engineerProfile);

        logger.info({ email: engineerEmail }, '✅ Test engineer user created with profile and wallet');
      }
    } else {
      logger.info('Test engineer user already exists');
    }

    logger.info('📝 Test Users Summary:');
    logger.info(`   Customer: ${customerEmail} / ${customerPassword}`);
    logger.info(`   Engineer: ${engineerEmail} / ${engineerPassword}`);
    logger.info('⚠️  These are test accounts for development only!');

  } catch (error: any) {
    logger.error({ error: error.message }, '❌ Failed to seed test users');
  }
}
