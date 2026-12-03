import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { NotificationController } from './notification.controller.js';

export class PaymentController {
  // Pay for booking from wallet (customer only)
  static async payFromWallet(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const bookingId = c.req.param('bookingId');

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const walletsCollection = db.collection('wallets');
      const transactionsCollection = db.collection('transactions');
      const escrowCollection = db.collection('escrow');

      // Get booking
      const booking = await bookingsCollection.findOne({ id: bookingId, customerId: user.id });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Check if booking is in payment_pending status
      if (booking.status !== 'payment_pending') {
        return ResponseHelper.badRequest(c, 'Booking is not ready for payment');
      }

      // Check if payment already made
      const existingEscrow = await escrowCollection.findOne({ bookingId, status: 'held' });
      if (existingEscrow) {
        return ResponseHelper.conflict(c, 'Payment already made for this booking');
      }

      // Get customer wallet
      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      const totalCost = booking.totalPrice;

      // Check sufficient balance
      if (wallet.balance < totalCost) {
        return ResponseHelper.badRequest(
          c,
          `Insufficient balance. Required: ₦${totalCost.toLocaleString()}, Available: ₦${wallet.balance.toLocaleString()}`
        );
      }

      // Claim the booking, then debit only if funds remain: no double or overdrawn payment
      const claimed = await bookingsCollection.updateOne(
        { id: bookingId, status: 'payment_pending' },
        { $set: { status: 'processing_payment' } }
      );
      if (!claimed.modifiedCount) {
        return ResponseHelper.conflict(c, 'Payment already made for this booking');
      }
      const debited = await walletsCollection.findOneAndUpdate(
        { userId: user.id, balance: { $gte: totalCost } },
        { $inc: { balance: -totalCost, totalSpent: totalCost }, $set: { updatedAt: new Date() } },
        { returnDocument: 'after' }
      );
      if (!debited) {
        await bookingsCollection.updateOne({ id: bookingId }, { $set: { status: 'payment_pending' } });
        return ResponseHelper.badRequest(c, 'Insufficient balance');
      }
      const balanceAfter = debited.balance;
      const balanceBefore = balanceAfter + totalCost;

      // Create transaction record
      const transaction = {
        id: crypto.randomUUID(),
        walletId: wallet.id,
        userId: user.id,
        type: 'escrow_hold',
        amount: totalCost,
        balanceBefore,
        balanceAfter,
        status: 'completed',
        reference: `ESCROW-${bookingId}`,
        description: `Payment for booking ${bookingId} - held in escrow`,
        metadata: {
          bookingId,
          engineerId: booking.engineerId,
          callOutFee: booking.callOutFee,
          workmanshipCost: booking.workmanshipCost,
          materialCost: booking.materialCost,
          platformFee: booking.platformFee,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await transactionsCollection.insertOne(transaction);

      // Create escrow record
      const escrow = {
        id: crypto.randomUUID(),
        bookingId,
        customerId: user.id,
        workerId: booking.engineerId,
        amount: totalCost,
        callOutFee: booking.callOutFee,
        workmanshipCost: booking.workmanshipCost,
        materialCost: booking.materialCost,
        platformFee: booking.platformFee,
        status: 'held',
        heldAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await escrowCollection.insertOne(escrow);

      // Update booking status
      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            status: 'in-progress',
            paymentStatus: 'paid',
            paidAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );

      logger.info(
        {
          bookingId,
          customerId: user.id,
          amount: totalCost,
          escrowId: escrow.id,
          transactionId: transaction.id,
        },
        'Payment completed - funds held in escrow'
      );

      // Notify customer payment success
      await NotificationController.createNotification({
        userId: user.id,
        type: 'payment',
        title: 'Payment Successful',
        message: `Your payment of ₦${totalCost.toLocaleString()} has been received and held in escrow.`,
        relatedId: bookingId,
        relatedType: 'booking',
        actionUrl: `/bookings/${bookingId}`,
      });
      // Notify engineer payment is in escrow
      if (booking.engineerId) {
        const engineersCollection = db.collection('engineers');
        const engineer = await engineersCollection.findOne({ id: booking.engineerId });
        if (engineer) {
          await NotificationController.createNotification({
            userId: engineer.userId,
            type: 'payment',
            title: 'Payment Received',
            message: `Payment of ₦${totalCost.toLocaleString()} is held in escrow for your booking.`,
            relatedId: bookingId,
            relatedType: 'booking',
            actionUrl: `/bookings/${bookingId}`,
          });
        }
      }

      return ResponseHelper.ok(
        c,
        {
          booking: await bookingsCollection.findOne({ id: bookingId }),
          transaction,
          escrow,
          newWalletBalance: balanceAfter,
        },
        'Payment successful. Funds held in escrow until work is completed.'
      );
    } catch (error) {
      logger.error({ error }, 'Error processing payment');
      return ResponseHelper.serverError(c, 'Failed to process payment');
    }
  }

  // Release escrow (system/admin - when work completed)
  static async releaseEscrow(c: Context) {
    try {
      const bookingId = c.req.param('bookingId');

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const escrowCollection = db.collection('escrow');
      const walletsCollection = db.collection('wallets');
      const transactionsCollection = db.collection('transactions');

      // Get booking
      const booking = await bookingsCollection.findOne({ id: bookingId });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Check if user is the customer
      const user = c.get('user');
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }
      if (booking.customerId !== user.id) {
        return ResponseHelper.forbidden(c, 'Only the customer can release funds from escrow');
      }

      // Check if booking is completed
      if (booking.status !== 'completed') {
        return ResponseHelper.badRequest(c, 'Can only release escrow for completed bookings');
      }

      // Get escrow
      const escrow = await escrowCollection.findOne({ bookingId, status: 'held' });

      if (!escrow) {
        return ResponseHelper.notFound(c, 'Escrow not found or already released');
      }

      // Get engineer
      const engineersCollection = db.collection('engineers');
      const engineer = await engineersCollection.findOne({ id: booking.engineerId });
      if (!engineer) {
        return ResponseHelper.notFound(c, 'Engineer not found');
      }

      // Get engineer wallet using engineer userId
      const engineerWallet = await walletsCollection.findOne({ userId: engineer.userId });

      if (!engineerWallet) {
        return ResponseHelper.notFound(c, 'Engineer wallet not found');
      }

      // Calculate payouts
      const engineerPayout = escrow.callOutFee + escrow.workmanshipCost * 0.8;
      const materialVendorPayout = escrow.materialCost * 0.8;
      const platformRevenue = escrow.platformFee;

      // Claim the escrow first so it cannot be released twice
      const claim = await escrowCollection.updateOne({ id: escrow.id, status: 'held' }, { $set: { status: 'released' } });
      if (!claim.modifiedCount) {
        return ResponseHelper.notFound(c, 'Escrow not found or already released');
      }

      // Credit engineer wallet
      const credited = await walletsCollection.findOneAndUpdate(
        { userId: engineer.userId },
        { $inc: { balance: engineerPayout }, $set: { updatedAt: new Date() } },
        { returnDocument: 'after' }
      );
      const engineerBalanceAfter = credited!.balance;
      const engineerBalanceBefore = engineerBalanceAfter - engineerPayout;

      // Create transaction for engineer
      const engineerTransaction = {
        id: crypto.randomUUID(),
        walletId: engineerWallet.id,
        userId: engineer.userId,
        type: 'escrow_release',
        amount: engineerPayout,
        balanceBefore: engineerBalanceBefore,
        balanceAfter: engineerBalanceAfter,
        status: 'completed',
        reference: `RELEASE-${bookingId}`,
        description: `Payment received for booking ${bookingId}`,
        metadata: {
          bookingId,
          customerId: booking.customerId,
          callOutFee: escrow.callOutFee,
          workmanshipPayout: escrow.workmanshipCost * 0.8,
          totalPayout: engineerPayout,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await transactionsCollection.insertOne(engineerTransaction);

      // Update escrow status
      await escrowCollection.updateOne(
        { id: escrow.id },
        {
          $set: {
            status: 'released',
            releasedAt: new Date(),
            engineerPayout,
            materialVendorPayout,
            platformRevenue,
            updatedAt: new Date(),
          },
        }
      );

      // Update booking paymentStatus to released
      await bookingsCollection.updateOne(
        { id: bookingId },
        {
          $set: {
            paymentStatus: 'released',
            updatedAt: new Date(),
          },
        }
      );

      logger.info(
        {
          bookingId,
          escrowId: escrow.id,
          engineerId: booking.engineerId,
          engineerPayout,
          platformRevenue,
        },
        'Escrow released - payment distributed'
      );

      // Notify engineer of payout
      if (booking.engineerId) {
        await NotificationController.createNotification({
          userId: engineer.userId,
          type: 'payment',
          title: 'Payment Released',
          message: `₦${engineerPayout.toLocaleString()} has been credited to your wallet for completing the job.`,
          relatedId: bookingId,
          relatedType: 'booking',
          actionUrl: `/bookings/${bookingId}`,
        });
      }

      return ResponseHelper.ok(
        c,
        {
          escrow: await escrowCollection.findOne({ id: escrow.id }),
          engineerTransaction,
          payouts: {
            engineer: engineerPayout,
            materialVendor: materialVendorPayout,
            platform: platformRevenue,
          },
        },
        'Escrow released successfully'
      );
    } catch (error) {
      logger.error({ error }, 'Error releasing escrow');
      return ResponseHelper.serverError(c, 'Failed to release escrow');
    }
  }

  // Refund escrow (system/admin - when booking cancelled)
  static async refundEscrow(c: Context) {
    try {
      const bookingId = c.req.param('bookingId');
      const body = await c.req.json();
      const { reason } = body;

      const db = await getDB();
      const bookingsCollection = db.collection('bookings');
      const escrowCollection = db.collection('escrow');
      const walletsCollection = db.collection('wallets');
      const transactionsCollection = db.collection('transactions');

      // Get booking
      const booking = await bookingsCollection.findOne({ id: bookingId });

      if (!booking) {
        return ResponseHelper.notFound(c, 'Booking not found');
      }

      // Check if booking is cancelled
      if (booking.status !== 'cancelled') {
        return ResponseHelper.badRequest(c, 'Can only refund escrow for cancelled bookings');
      }

      // Get escrow
      const escrow = await escrowCollection.findOne({ bookingId, status: 'held' });

      if (!escrow) {
        return ResponseHelper.notFound(c, 'Escrow not found or already processed');
      }

      // Get customer wallet
      const customerWallet = await walletsCollection.findOne({ userId: booking.customerId });

      if (!customerWallet) {
        return ResponseHelper.notFound(c, 'Customer wallet not found');
      }

      // Claim the escrow first so it cannot be refunded twice
      const claim = await escrowCollection.updateOne({ id: escrow.id, status: 'held' }, { $set: { status: 'refunded' } });
      if (!claim.modifiedCount) {
        return ResponseHelper.notFound(c, 'Escrow not found or already processed');
      }

      // Refund to customer wallet
      const balanceBefore = customerWallet.balance;
      const balanceAfter = balanceBefore + escrow.amount;

      await walletsCollection.updateOne(
        { userId: booking.customerId },
        {
          $set: {
            balance: balanceAfter,
            totalSpent: Math.max(0, (customerWallet.totalSpent || 0) - escrow.amount),
            updatedAt: new Date(),
          },
        }
      );

      // Create refund transaction
      const refundTransaction = {
        id: crypto.randomUUID(),
        walletId: customerWallet.id,
        userId: booking.customerId,
        type: 'refund',
        amount: escrow.amount,
        balanceBefore,
        balanceAfter,
        status: 'completed',
        reference: `REFUND-${bookingId}`,
        description: `Refund for cancelled booking ${bookingId}`,
        metadata: {
          bookingId,
          reason: reason || 'Booking cancelled',
          originalAmount: escrow.amount,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await transactionsCollection.insertOne(refundTransaction);

      // Update escrow status
      await escrowCollection.updateOne(
        { id: escrow.id },
        {
          $set: {
            status: 'refunded',
            refundedAt: new Date(),
            refundReason: reason || 'Booking cancelled',
            updatedAt: new Date(),
          },
        }
      );

      logger.info(
        {
          bookingId,
          escrowId: escrow.id,
          customerId: booking.customerId,
          refundAmount: escrow.amount,
        },
        'Escrow refunded to customer'
      );

      // Notify customer of refund
      await NotificationController.createNotification({
        userId: booking.customerId,
        type: 'refund',
        title: 'Refund Processed',
        message: `₦${escrow.amount.toLocaleString()} has been refunded to your wallet.`,
        relatedId: bookingId,
        relatedType: 'booking',
        actionUrl: `/wallet`,
      });

      return ResponseHelper.ok(
        c,
        {
          escrow: await escrowCollection.findOne({ id: escrow.id }),
          refundTransaction,
          newWalletBalance: balanceAfter,
        },
        'Refund processed successfully'
      );
    } catch (error) {
      logger.error({ error }, 'Error refunding escrow');
      return ResponseHelper.serverError(c, 'Failed to process refund');
    }
  }
}
