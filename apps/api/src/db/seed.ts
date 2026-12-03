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

    if (process.env.NODE_ENV === 'production' && !(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD)) {
      logger.warn('No admin seeded: set ADMIN_EMAIL and ADMIN_PASSWORD');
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

export async function seedCategoriesAndServices() {
  try {
    const db = await getDB();
    const categoriesCollection = db.collection('categories');
    const servicesCollection = db.collection('services');

    // Check if categories already exist
    const existingCategories = await categoriesCollection.countDocuments();

    if (existingCategories > 0) {
      logger.info('Categories and services already exist, skipping seed');
      return;
    }

    // Define categories with their services
    const categoriesData = [
      {
        id: crypto.randomUUID(),
        name: 'Electrical Services',
        description: 'Professional electrical installation, repair, and maintenance services',
        icon: '⚡',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        services: [
          {
            id: crypto.randomUUID(),
            name: 'Electrical Wiring Installation',
            description: 'Complete electrical wiring for new buildings or renovations',
            price: 50000,
            duration: '2-3 days',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Light Fixture Installation',
            description: 'Installation of ceiling lights, chandeliers, and wall lights',
            price: 15000,
            duration: '2-4 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Socket and Switch Repair',
            description: 'Repair or replacement of faulty sockets and switches',
            price: 8000,
            duration: '1-2 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Circuit Breaker Installation',
            description: 'Installation and configuration of circuit breakers',
            price: 25000,
            duration: '3-5 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Generator Installation',
            description: 'Professional generator installation and connection',
            price: 80000,
            duration: '1-2 days',
            isActive: true,
          },
        ],
      },
      {
        id: crypto.randomUUID(),
        name: 'Plumbing Services',
        description: 'Expert plumbing installation, repair, and maintenance',
        icon: '🔧',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        services: [
          {
            id: crypto.randomUUID(),
            name: 'Pipe Installation',
            description: 'Installation of water supply and drainage pipes',
            price: 40000,
            duration: '1-2 days',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Leak Repair',
            description: 'Detection and repair of water leaks',
            price: 12000,
            duration: '2-3 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Toilet Installation',
            description: 'Installation of new toilets and fixtures',
            price: 20000,
            duration: '3-4 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Water Heater Installation',
            description: 'Installation and setup of water heaters',
            price: 35000,
            duration: '4-6 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Drain Cleaning',
            description: 'Professional drain and sewer cleaning',
            price: 15000,
            duration: '2-3 hours',
            isActive: true,
          },
        ],
      },
      {
        id: crypto.randomUUID(),
        name: 'HVAC Services',
        description: 'Heating, ventilation, and air conditioning services',
        icon: '❄️',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        services: [
          {
            id: crypto.randomUUID(),
            name: 'Air Conditioner Installation',
            description: 'Professional AC installation and setup',
            price: 45000,
            duration: '4-6 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'AC Repair and Servicing',
            description: 'Repair and maintenance of air conditioning units',
            price: 18000,
            duration: '2-3 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'AC Gas Refilling',
            description: 'Refrigerant gas refilling for air conditioners',
            price: 12000,
            duration: '1-2 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Ventilation System Installation',
            description: 'Installation of exhaust fans and ventilation systems',
            price: 30000,
            duration: '3-5 hours',
            isActive: true,
          },
        ],
      },
      {
        id: crypto.randomUUID(),
        name: 'Appliance Repair',
        description: 'Repair and maintenance of home appliances',
        icon: '🔌',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        services: [
          {
            id: crypto.randomUUID(),
            name: 'Refrigerator Repair',
            description: 'Diagnosis and repair of refrigerator issues',
            price: 15000,
            duration: '2-3 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Washing Machine Repair',
            description: 'Repair of washing machine problems',
            price: 12000,
            duration: '2-3 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Microwave Repair',
            description: 'Microwave oven repair and maintenance',
            price: 10000,
            duration: '1-2 hours',
            isActive: true,
          },
          {
            id: crypto.randomUUID(),
            name: 'Oven and Stove Repair',
            description: 'Repair of gas and electric ovens and stoves',
            price: 14000,
            duration: '2-3 hours',
            isActive: true,
          },
        ],
      },
    ];

    // Insert categories and services
    for (const categoryData of categoriesData) {
      const { services, ...category } = categoryData;

      // Insert category
      await categoriesCollection.insertOne(category);

      // Insert services for this category
      for (const service of services) {
        await servicesCollection.insertOne({
          ...service,
          categoryId: category.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      logger.info({ category: category.name, servicesCount: services.length }, '✅ Category and services created');
    }

    logger.info('✅ All categories and services seeded successfully');
    logger.info(`   Total Categories: ${categoriesData.length}`);
    logger.info(`   Total Services: ${categoriesData.reduce((sum, cat) => sum + cat.services.length, 0)}`);

  } catch (error: any) {
    logger.error({ error: error.message }, '❌ Failed to seed categories and services');
  }
}

