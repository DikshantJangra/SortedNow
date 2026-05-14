import { getDB } from '../db/index.js';
import { logger } from './logger.js';
import { PaystackService } from './paystack.js';
import { sendEmail } from './email/brevo.js';
import { SUBSCRIPTION_PLANS } from '../controllers/subscription.controller.js';
import { PaymentVerificationService } from '../services/payment-verification.service.js';

// Cron job to mark engineers as offline if inactive for more than 5 minutes
export async function startEngineerOfflineCron() {
  const INTERVAL = 5 * 60 * 1000; // 5 minutes in milliseconds
  const INACTIVITY_THRESHOLD = 5 * 60 * 1000; // 5 minutes

  setInterval(async () => {
    try {
      const db = await getDB();
      const engineersCollection = db.collection('engineers');

      const fiveMinutesAgo = new Date(Date.now() - INACTIVITY_THRESHOLD);

      // Find engineers who are online but haven't been active in the last 5 minutes
      const result = await engineersCollection.updateMany(
        {
          isOnline: true,
          lastActivityAt: { $lt: fiveMinutesAgo },
        },
        {
          $set: {
            isOnline: false,
          },
        }
      );

      if (result.modifiedCount > 0) {
        logger.info({ count: result.modifiedCount }, 'Engineers marked as offline due to inactivity');
      }
    } catch (error) {
      logger.error({ error }, 'Error in engineer offline cron job');
    }
  }, INTERVAL);

  logger.info('Engineer offline cron job started (runs every 5 minutes)');
}

// Cron job to handle subscription expiry and auto-renewal (runs every hour)
export async function startSubscriptionCron() {
  const INTERVAL = 60 * 60 * 1000; // 1 hour

  const run = async () => {
    try {
      const db = await getDB();
      const subscriptionsCollection = db.collection('subscriptions');
      const usersCollection = db.collection('user');
      const now = new Date();

      // 1. Expire subscriptions that have passed their end date
      const expired = await subscriptionsCollection.find({
        status: 'active',
        endDate: { $lt: now },
        autoRenew: false,
      }).toArray();

      for (const sub of expired) {
        await subscriptionsCollection.updateOne(
          { id: sub.id },
          { $set: { status: 'expired', updatedAt: now } }
        );

        const user = await usersCollection.findOne({ id: sub.userId });
        if (user?.email) {
          await sendEmail({
            to: user.email,
            subject: '⚠️ Your Subscription Has Expired',
            html: `
              <h2>Subscription Expired</h2>
              <p>Hi ${user.name},</p>
              <p>Your <strong>${sub.planName}</strong> subscription has expired.</p>
              <p>Renew now to continue enjoying premium benefits.</p>
            `,
          });
        }

        logger.info({ subscriptionId: sub.id, userId: sub.userId }, 'Subscription expired');
      }

      // 2. Auto-renew subscriptions expiring within 24 hours
      const renewalWindow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const toRenew = await subscriptionsCollection.find({
        status: 'active',
        endDate: { $lt: renewalWindow, $gte: now },
        autoRenew: true,
        renewalInitiated: { $ne: true },
      }).toArray();

      for (const sub of toRenew) {
        const user = await usersCollection.findOne({ id: sub.userId });
        if (!user?.email) continue;

        const plan = SUBSCRIPTION_PLANS[sub.planId as keyof typeof SUBSCRIPTION_PLANS];
        if (!plan) continue;

        try {
          // Get frontend URL and sanitize it
          const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');

          // Initialize renewal payment
          const reference = PaystackService.generateReference('SUB-RENEW');
          const payment = await PaystackService.initializePayment({
            email: user.email,
            amount: PaystackService.nairaToKobo(plan.price),
            reference,
            callback_url: `${frontendUrl}/subscriptions?reference=${reference}`,
            metadata: {
              type: 'subscription_renewal',
              planId: sub.planId,
              userId: sub.userId,
              subscriptionId: sub.id,
            },
          });

          if (payment.status) {
            // Mark renewal as initiated
            await subscriptionsCollection.updateOne(
              { id: sub.id },
              { $set: { renewalInitiated: true, renewalReference: reference, updatedAt: now } }
            );

            // Send renewal email with payment link
            await sendEmail({
              to: user.email,
              subject: `🔄 Renew Your ${plan.name} Subscription`,
              html: `
                <h2>Subscription Renewal</h2>
                <p>Hi ${user.name},</p>
                <p>Your <strong>${plan.name}</strong> subscription expires soon.</p>
                <p>Click below to renew for another month at ₦${plan.price.toLocaleString()}:</p>
                <a href="${payment.data.authorization_url}" style="background:#007bff;color:white;padding:12px 24px;text-decoration:none;border-radius:5px;display:inline-block;margin-top:10px;">
                  Renew Now
                </a>
              `,
            });

            logger.info({ subscriptionId: sub.id, userId: sub.userId, reference }, 'Subscription renewal initiated');
          }
        } catch (err) {
          logger.error({ err, subscriptionId: sub.id }, 'Failed to initiate subscription renewal');
        }
      }

      // 3. Mark past_due subscriptions (expired with autoRenew=true but payment not completed)
      await subscriptionsCollection.updateMany(
        {
          status: 'active',
          endDate: { $lt: now },
          autoRenew: true,
        },
        { $set: { status: 'past_due', updatedAt: now } }
      );

      if (expired.length > 0 || toRenew.length > 0) {
        logger.info({
          expired: expired.length,
          renewalInitiated: toRenew.length,
        }, 'Subscription cron completed');
      }
    } catch (error) {
      logger.error({ error }, 'Error in subscription cron job');
    }
  };

  // Run immediately on start, then every hour
  await run();
  setInterval(run, INTERVAL);

  logger.info('Subscription cron job started (runs every hour)');
}

// Cron job to verify pending payments (runs every hour)
export async function startPaymentVerificationCron() {
  const INTERVAL = 60 * 60 * 1000; // 1 hour

  const run = async () => {
    try {
      const db = await getDB();
      
      // 1. Verify pending subscriptions (initial and renewal)
      const pendingSubscriptions = await db.collection('subscriptions').find({
        $or: [
          { status: 'pending' },
          { renewalInitiated: true }
        ],
        updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) } // At least 5 minutes old
      }).toArray();

      for (const sub of pendingSubscriptions) {
        const reference = sub.status === 'pending' ? sub.paymentReference : sub.renewalReference;
        if (reference) {
          await PaymentVerificationService.verifySubscription(reference, sub.userId);
        }
      }

      // 2. Verify pending wallet deposits
      const pendingDeposits = await db.collection('transactions').find({
        type: 'deposit',
        status: 'pending',
        createdAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) } // At least 5 minutes old
      }).toArray();

      for (const deposit of pendingDeposits) {
        await PaymentVerificationService.verifyDeposit(deposit.reference, deposit.userId);
      }

      if (pendingSubscriptions.length > 0 || pendingDeposits.length > 0) {
        logger.info({
          subscriptions: pendingSubscriptions.length,
          deposits: pendingDeposits.length
        }, 'Payment verification cron completed');
      }
    } catch (error) {
      logger.error({ error }, 'Error in payment verification cron job');
    }
  };

  // Run immediately on start, then every hour
  await run();
  setInterval(run, INTERVAL);

  logger.info('Payment verification cron job started (runs every hour)');
}
