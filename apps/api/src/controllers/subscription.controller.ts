import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { PaystackService } from '../lib/paystack.js';
import { sendEmail } from '../lib/email/brevo.js';

// ─── PRICE CONFIG ────────────────────────────────────────────────────────────
// Switch between test and production prices here
const PRICES = {
    test: { basic: 1, standard: 2, premium: 3 },
    production: { basic: 7500, standard: 15000, premium: 50000 },
};

const ENV = (process.env.NODE_ENV === 'production') ? 'production' : 'test';
const PLAN_PRICES = PRICES[ENV];
// ─────────────────────────────────────────────────────────────────────────────

// Subscription plans definition
export const SUBSCRIPTION_PLANS = {
    basic: {
        id: 'basic',
        name: 'Basic',
        price: PLAN_PRICES.basic,
        description: 'For light, occasional usage best for: individuals or small households',
        features: [
            'Access to verified professionals',
            'Standard booking priority',
            'Reduced call-out fees',
            '24/7 support',
            'Track all jobs in real time',
        ],
        durationDays: 30,
    },
    standard: {
        id: 'standard',
        name: 'Standard',
        price: PLAN_PRICES.standard,
        description: 'For consistent home maintenance, best for: active homes and busy professionals',
        features: [
            'Everything on Basic',
            'Faster booking priority',
            'More call-out coverage',
            'Priority support',
        ],
        durationDays: 30,
    },
    premium: {
        id: 'premium',
        name: 'Premium',
        price: PLAN_PRICES.premium,
        description: 'For full-service convenience, best for: landlords, large homes, and high-frequency users',
        features: [
            'Everything on Plus',
            'Parts & labour included',
            'Same-day guarantee',
            'Annual home inspection',
            'Dedicated account manager',
        ],
        durationDays: 30,
    },
};

export class SubscriptionController {
    // Get all available plans (public)
    static async getPlans(c: Context) {
        return ResponseHelper.ok(c, { plans: Object.values(SUBSCRIPTION_PLANS) });
    }

    // Get current user subscription
    static async getMySubscription(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const db = await getDB();
            const subscription = await db.collection('subscriptions').findOne({
                userId: user.id,
                status: { $in: ['active', 'past_due'] },
            });

            return ResponseHelper.ok(c, { subscription: subscription || null });
        } catch (error) {
            logger.error({ error }, 'Error fetching subscription');
            return ResponseHelper.serverError(c, 'Failed to fetch subscription');
        }
    }

    // Subscribe to a plan (initialize Paystack payment)
    static async subscribe(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const { planId } = await c.req.json();
            const plan = SUBSCRIPTION_PLANS[planId as keyof typeof SUBSCRIPTION_PLANS];

            if (!plan) {
                return ResponseHelper.badRequest(c, `Invalid plan. Choose: ${Object.keys(SUBSCRIPTION_PLANS).join(', ')}`);
            }

            const db = await getDB();
            const subscriptionsCollection = db.collection('subscriptions');

            // Check for existing active subscription
            const existing = await subscriptionsCollection.findOne({
                userId: user.id,
                status: { $in: ['active', 'past_due'] },
            });

            if (existing && existing.planId === planId) {
                return ResponseHelper.badRequest(c, 'You already have an active subscription to this plan');
            }

            // Initialize Paystack payment
            const reference = PaystackService.generateReference('SUB');
            const payment = await PaystackService.initializePayment({
                email: user.email,
                amount: PaystackService.nairaToKobo(plan.price),
                reference,
                callback_url: `${process.env.FRONTEND_URL}/subscriptions?reference=${reference}`,
                metadata: {
                    type: 'subscription',
                    planId,
                    userId: user.id,
                    isUpgrade: !!existing,
                    previousPlanId: existing?.planId || null,
                },
            });

            if (!payment.status) {
                return ResponseHelper.serverError(c, 'Failed to initialize payment');
            }

            // Store pending subscription record
            await subscriptionsCollection.insertOne({
                id: crypto.randomUUID(),
                userId: user.id,
                planId,
                planName: plan.name,
                amount: plan.price,
                status: 'pending',
                paymentReference: reference,
                startDate: null,
                endDate: null,
                autoRenew: true,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            logger.info({ userId: user.id, planId, reference }, 'Subscription payment initialized');

            return ResponseHelper.ok(c, {
                authorizationUrl: payment.data.authorization_url,
                reference,
                plan,
            });
        } catch (error) {
            logger.error({ error }, 'Error initializing subscription');
            return ResponseHelper.serverError(c, 'Failed to initialize subscription');
        }
    }

    // Verify subscription payment and activate
    static async verifySubscription(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const { reference } = c.req.param();
            const db = await getDB();
            const subscriptionsCollection = db.collection('subscriptions');

            // Find pending subscription
            const subscription = await subscriptionsCollection.findOne({
                paymentReference: reference,
                userId: user.id,
                status: 'pending',
            });

            if (!subscription) {
                return ResponseHelper.notFound(c, 'Subscription payment not found');
            }

            // Verify with Paystack
            const verification = await PaystackService.verifyPayment(reference);

            if (!verification.status || verification.data.status !== 'success') {
                return ResponseHelper.badRequest(c, 'Payment verification failed');
            }

            const plan = SUBSCRIPTION_PLANS[subscription.planId as keyof typeof SUBSCRIPTION_PLANS];
            const now = new Date();
            const endDate = new Date(now);
            endDate.setDate(endDate.getDate() + plan.durationDays);

            // Cancel any existing active subscription (upgrade/downgrade)
            await subscriptionsCollection.updateMany(
                { userId: user.id, status: 'active' },
                { $set: { status: 'cancelled', cancelledAt: now, updatedAt: now } }
            );

            // Activate new subscription
            await subscriptionsCollection.updateOne(
                { id: subscription.id },
                {
                    $set: {
                        status: 'active',
                        startDate: now,
                        endDate,
                        updatedAt: now,
                    },
                }
            );

            // Record transaction
            await db.collection('transactions').insertOne({
                id: crypto.randomUUID(),
                userId: user.id,
                type: 'subscription',
                amount: plan.price,
                status: 'completed',
                reference,
                description: `${plan.name} subscription - ${now.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })}`,
                metadata: { planId: subscription.planId, subscriptionId: subscription.id },
                createdAt: now,
                updatedAt: now,
            });

            // Send confirmation email
            await sendEmail({
                to: user.email,
                subject: `✅ ${plan.name} Subscription Activated`,
                html: `
          <h2>Subscription Activated!</h2>
          <p>Hi ${user.name},</p>
          <p>Your <strong>${plan.name}</strong> subscription has been activated.</p>
          <p><strong>Valid until:</strong> ${endDate.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p><strong>Amount paid:</strong> ₦${plan.price.toLocaleString()}</p>
          <p>Enjoy your subscription benefits!</p>
        `,
            });

            logger.info({ userId: user.id, planId: subscription.planId, endDate }, 'Subscription activated');

            return ResponseHelper.ok(c, {
                subscription: { ...subscription, status: 'active', startDate: now, endDate },
                plan,
            }, `${plan.name} subscription activated successfully`);
        } catch (error) {
            logger.error({ error }, 'Error verifying subscription');
            return ResponseHelper.serverError(c, 'Failed to verify subscription');
        }
    }

    // Upgrade or downgrade plan
    static async changePlan(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const { planId } = await c.req.json();
            const newPlan = SUBSCRIPTION_PLANS[planId as keyof typeof SUBSCRIPTION_PLANS];

            if (!newPlan) {
                return ResponseHelper.badRequest(c, `Invalid plan. Choose: ${Object.keys(SUBSCRIPTION_PLANS).join(', ')}`);
            }

            const db = await getDB();
            const existing = await db.collection('subscriptions').findOne({
                userId: user.id,
                status: 'active',
            });

            if (!existing) {
                return ResponseHelper.badRequest(c, 'No active subscription found. Please subscribe first.');
            }

            if (existing.planId === planId) {
                return ResponseHelper.badRequest(c, 'You are already on this plan');
            }

            const currentPlan = SUBSCRIPTION_PLANS[existing.planId as keyof typeof SUBSCRIPTION_PLANS];
            const isUpgrade = newPlan.price > currentPlan.price;

            // Initialize payment for new plan
            const reference = PaystackService.generateReference('SUB-CHANGE');
            const payment = await PaystackService.initializePayment({
                email: user.email,
                amount: PaystackService.nairaToKobo(newPlan.price),
                reference,
                callback_url: `${process.env.FRONTEND_URL}/subscriptions?reference=${reference}`,
                metadata: {
                    type: 'subscription_change',
                    planId,
                    userId: user.id,
                    isUpgrade,
                    previousPlanId: existing.planId,
                    previousSubscriptionId: existing.id,
                },
            });

            if (!payment.status) {
                return ResponseHelper.serverError(c, 'Failed to initialize payment');
            }

            // Store pending subscription
            await db.collection('subscriptions').insertOne({
                id: crypto.randomUUID(),
                userId: user.id,
                planId,
                planName: newPlan.name,
                amount: newPlan.price,
                status: 'pending',
                paymentReference: reference,
                startDate: null,
                endDate: null,
                autoRenew: true,
                isUpgrade,
                previousPlanId: existing.planId,
                createdAt: new Date(),
                updatedAt: new Date(),
            });

            logger.info({ userId: user.id, from: existing.planId, to: planId, isUpgrade }, 'Plan change initiated');

            return ResponseHelper.ok(c, {
                authorizationUrl: payment.data.authorization_url,
                reference,
                currentPlan,
                newPlan,
                isUpgrade,
            }, `${isUpgrade ? 'Upgrade' : 'Downgrade'} to ${newPlan.name} initiated`);
        } catch (error) {
            logger.error({ error }, 'Error changing plan');
            return ResponseHelper.serverError(c, 'Failed to change plan');
        }
    }

    // Cancel subscription
    static async cancelSubscription(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const db = await getDB();
            const subscription = await db.collection('subscriptions').findOne({
                userId: user.id,
                status: 'active',
            });

            if (!subscription) {
                return ResponseHelper.notFound(c, 'No active subscription found');
            }

            await db.collection('subscriptions').updateOne(
                { id: subscription.id },
                {
                    $set: {
                        status: 'cancelled',
                        autoRenew: false,
                        cancelledAt: new Date(),
                        updatedAt: new Date(),
                    },
                }
            );

            logger.info({ userId: user.id, planId: subscription.planId }, 'Subscription cancelled');

            return ResponseHelper.ok(c, {
                message: 'Subscription cancelled. You will retain access until the end of your billing period.',
                accessUntil: subscription.endDate,
            });
        } catch (error) {
            logger.error({ error }, 'Error cancelling subscription');
            return ResponseHelper.serverError(c, 'Failed to cancel subscription');
        }
    }

    // Toggle auto-renew
    static async toggleAutoRenew(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const { autoRenew } = await c.req.json();

            const db = await getDB();
            const subscription = await db.collection('subscriptions').findOne({
                userId: user.id,
                status: 'active',
            });

            if (!subscription) {
                return ResponseHelper.notFound(c, 'No active subscription found');
            }

            await db.collection('subscriptions').updateOne(
                { id: subscription.id },
                { $set: { autoRenew: !!autoRenew, updatedAt: new Date() } }
            );

            return ResponseHelper.ok(c, {
                autoRenew: !!autoRenew,
                message: autoRenew ? 'Auto-renew enabled' : 'Auto-renew disabled',
            });
        } catch (error) {
            logger.error({ error }, 'Error toggling auto-renew');
            return ResponseHelper.serverError(c, 'Failed to update auto-renew');
        }
    }

    // Get subscription history
    static async getHistory(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);

            const page = parseInt(c.req.query('page') || '1');
            const limit = parseInt(c.req.query('limit') || '10');
            const skip = (page - 1) * limit;

            const db = await getDB();
            const [subscriptions, total] = await Promise.all([
                db.collection('subscriptions')
                    .find({ userId: user.id })
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .toArray(),
                db.collection('subscriptions').countDocuments({ userId: user.id }),
            ]);

            return ResponseHelper.paginated(c, subscriptions, {
                page, limit, total, totalPages: Math.ceil(total / limit),
            });
        } catch (error) {
            logger.error({ error }, 'Error fetching subscription history');
            return ResponseHelper.serverError(c, 'Failed to fetch subscription history');
        }
    }

    // Admin: Get all subscriptions
    static async adminGetAll(c: Context) {
        try {
            const user = c.get('user');
            if (!user) return ResponseHelper.unauthorized(c);
            if (user.role !== 'admin') return ResponseHelper.forbidden(c, 'Admin access required');

            const page = parseInt(c.req.query('page') || '1');
            const limit = parseInt(c.req.query('limit') || '20');
            const status = c.req.query('status');
            const skip = (page - 1) * limit;

            const db = await getDB();
            const query: any = {};
            if (status) query.status = status;

            const [subscriptions, total] = await Promise.all([
                db.collection('subscriptions')
                    .find(query)
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .toArray(),
                db.collection('subscriptions').countDocuments(query),
            ]);

            // Enrich with user details
            const usersCollection = db.collection('user');
            const enriched = await Promise.all(
                subscriptions.map(async (sub) => {
                    const subUser = await usersCollection.findOne({ id: sub.userId });
                    return { ...sub, user: { id: subUser?.id, name: subUser?.name, email: subUser?.email } };
                })
            );

            return ResponseHelper.paginated(c, enriched, {
                page, limit, total, totalPages: Math.ceil(total / limit),
            });
        } catch (error) {
            logger.error({ error }, 'Error fetching all subscriptions');
            return ResponseHelper.serverError(c, 'Failed to fetch subscriptions');
        }
    }
}
