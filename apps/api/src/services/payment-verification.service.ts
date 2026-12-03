import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { PaystackService } from '../lib/paystack.js';
import { sendEmail } from '../lib/email/brevo.js';
import { SUBSCRIPTION_PLANS } from '../controllers/subscription.controller.js';

export class PaymentVerificationService {
    /**
     * Verify and process a pending subscription (initial or renewal)
     */
    static async verifySubscription(reference: string, userId: string) {
        try {
            const db = await getDB();
            const subscriptionsCollection = db.collection('subscriptions');

            // Find subscription by either paymentReference (initial) or renewalReference (renewal)
            const subscription = await subscriptionsCollection.findOne({
                $or: [
                    { paymentReference: reference, userId: userId },
                    { renewalReference: reference, userId: userId }
                ]
            });

            if (!subscription) {
                logger.warn({ reference, userId }, 'Subscription not found for verification');
                return { success: false, message: 'Subscription not found' };
            }

            // If already active and this isn't a renewal that was just completed
            if (subscription.status === 'active' && subscription.renewalReference !== reference) {
                return { success: true, subscription };
            }

            // Verify with Paystack
            const verification = await PaystackService.verifyPayment(reference);

            if (!verification.status || verification.data.status !== 'success') {
                logger.info({ reference, status: verification.data?.status }, 'Subscription payment not successful yet');
                return { success: false, message: 'Payment not successful' };
            }

            const plan = SUBSCRIPTION_PLANS[subscription.planId as keyof typeof SUBSCRIPTION_PLANS];
            if (!plan) {
                logger.error({ planId: subscription.planId }, 'Invalid plan ID in subscription');
                return { success: false, message: 'Invalid plan' };
            }

            const now = new Date();
            let startDate = now;
            let endDate = new Date(now);
            endDate.setDate(endDate.getDate() + plan.durationDays);

            const isRenewal = subscription.renewalReference === reference;

            if (isRenewal) {
                // If it's a renewal, we might want to start from the current end date if it's in the future
                const currentEndDate = subscription.endDate ? new Date(subscription.endDate) : now;
                startDate = currentEndDate > now ? currentEndDate : now;
                endDate = new Date(startDate);
                endDate.setDate(endDate.getDate() + plan.durationDays);

                await subscriptionsCollection.updateOne(
                    { id: subscription.id },
                    {
                        $set: {
                            status: 'active',
                            endDate,
                            renewalInitiated: false,
                            renewalReference: null,
                            updatedAt: now,
                        },
                    }
                );
            } else {
                // Initial subscription: Cancel any other existing active subscription
                await subscriptionsCollection.updateMany(
                    { userId: userId, status: 'active', id: { $ne: subscription.id } },
                    { $set: { status: 'cancelled', cancelledAt: now, updatedAt: now } }
                );

                // Activate this subscription
                await subscriptionsCollection.updateOne(
                    { id: subscription.id },
                    {
                        $set: {
                            status: 'active',
                            startDate,
                            endDate,
                            updatedAt: now,
                        },
                    }
                );
            }

            // Record transaction
            await db.collection('transactions').insertOne({
                id: crypto.randomUUID(),
                userId: userId,
                type: isRenewal ? 'subscription_renewal' : 'subscription',
                amount: plan.price,
                status: 'completed',
                reference,
                description: `${plan.name} subscription ${isRenewal ? 'renewal' : ''} - ${now.toLocaleDateString('en-NG', { month: 'long', year: 'numeric' })}`,
                metadata: { 
                    planId: subscription.planId, 
                    subscriptionId: subscription.id,
                    isRenewal 
                },
                createdAt: now,
                updatedAt: now,
            });

            // Get user for email
            const user = await db.collection('user').findOne({ id: userId });
            if (user?.email) {
                await sendEmail({
                    to: user.email,
                    subject: isRenewal ? `🔄 ${plan.name} Subscription Renewed` : `✅ ${plan.name} Subscription Activated`,
                    html: `
                        <h2>Subscription ${isRenewal ? 'Renewed' : 'Activated'}!</h2>
                        <p>Hi ${user.name},</p>
                        <p>Your <strong>${plan.name}</strong> subscription has been ${isRenewal ? 'renewed' : 'activated'}.</p>
                        <p><strong>Valid until:</strong> ${endDate.toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                        <p><strong>Amount paid:</strong> ₦${plan.price.toLocaleString()}</p>
                        <p>Enjoy your subscription benefits!</p>
                    `,
                });
            }

            logger.info({ userId, planId: subscription.planId, reference, isRenewal }, 'Subscription verified via service');
            return { success: true, subscription: { ...subscription, status: 'active', endDate } };
        } catch (error) {
            logger.error({ error, reference, userId }, 'Error in verifySubscription service');
            return { success: false, error };
        }
    }

    /**
     * Verify and process a pending wallet deposit
     */
    static async verifyDeposit(reference: string, userId: string) {
        try {
            const db = await getDB();
            const transactionsCollection = db.collection('transactions');
            const walletsCollection = db.collection('wallets');

            // Find transaction
            const transaction = await transactionsCollection.findOne({
                reference,
                userId: userId,
                type: 'deposit',
                status: 'pending'
            });

            if (!transaction) {
                logger.warn({ reference, userId }, 'Deposit transaction not found for verification');
                return { success: false, message: 'Transaction not found' };
            }

            // Verify with Paystack
            const verification = await PaystackService.verifyPayment(reference);

            if (!verification.status || verification.data.status !== 'success') {
                if (verification.data?.status === 'failed') {
                    await transactionsCollection.updateOne(
                        { id: transaction.id },
                        { $set: { status: 'failed', updatedAt: new Date() } }
                    );
                }
                return { success: false, message: 'Payment not successful' };
            }

            // Get wallet
            const wallet = await walletsCollection.findOne({ userId: userId });
            if (!wallet) {
                logger.error({ userId }, 'Wallet not found for deposit verification');
                return { success: false, message: 'Wallet not found' };
            }

            const amountInNaira = PaystackService.koboToNaira(verification.data.amount);

            // Claim the pending transaction first so webhook and redirect cannot both credit it
            const claim = await transactionsCollection.updateOne(
                { id: transaction.id, status: 'pending' },
                { $set: { status: 'completed', updatedAt: new Date() } }
            );
            if (!claim.modifiedCount) {
                return { success: false, message: 'Transaction already processed' };
            }

            const updated = await walletsCollection.findOneAndUpdate(
                { id: wallet.id },
                { $inc: { balance: amountInNaira, totalDeposits: amountInNaira }, $set: { updatedAt: new Date() } },
                { returnDocument: 'after' }
            );
            const newBalance = updated!.balance;
            await transactionsCollection.updateOne({ id: transaction.id }, { $set: { balanceAfter: newBalance } });

            logger.info({ userId, amount: amountInNaira, reference }, 'Deposit verified and wallet credited via service');
            return { success: true, balance: newBalance };
        } catch (error) {
            logger.error({ error, reference, userId }, 'Error in verifyDeposit service');
            return { success: false, error };
        }
    }
}
