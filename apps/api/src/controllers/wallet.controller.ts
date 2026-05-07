import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { PaystackService } from '../lib/paystack.js';

export class WalletController {
  // Create wallet for new user
  static async createWallet(userId: string) {
    try {
      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      // Check if wallet already exists
      const existingWallet = await walletsCollection.findOne({ userId });
      if (existingWallet) {
        logger.info({ userId }, 'Wallet already exists for user');
        return { success: true, wallet: existingWallet };
      }

      // Create new wallet
      const newWallet = {
        id: crypto.randomUUID(),
        userId,
        balance: 0,
        totalDeposits: 0,
        totalWithdrawals: 0,
        totalSpent: 0,
        currency: 'NGN',
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await walletsCollection.insertOne(newWallet);

      logger.info({ userId, walletId: newWallet.id }, 'Wallet created successfully');

      return { success: true, wallet: newWallet };
    } catch (error) {
      logger.error({ error, userId }, 'Error creating wallet');
      return { success: false, error };
    }
  }

  // Get user wallet
  static async getWallet(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        // Create wallet if it doesn't exist (for existing users)
        const createResult = await WalletController.createWallet(user.id);
        if (createResult.success) {
          return ResponseHelper.ok(c, { wallet: createResult.wallet });
        }
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      logger.info({ userId: user.id }, 'Fetched wallet details');

      return ResponseHelper.ok(c, { wallet });
    } catch (error) {
      logger.error({ error }, 'Error fetching wallet');
      return ResponseHelper.serverError(c, 'Failed to fetch wallet');
    }
  }

  // Get wallet balance
  static async getBalance(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      logger.info({ userId: user.id, balance: wallet.balance }, 'Fetched wallet balance');

      return ResponseHelper.ok(c, {
        balance: wallet.balance,
        currency: wallet.currency,
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching balance');
      return ResponseHelper.serverError(c, 'Failed to fetch balance');
    }
  }

  // Get transaction history
  static async getTransactions(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '20');
      const type = c.req.query('type'); // Filter by transaction type
      const skip = (page - 1) * limit;

      const db = await getDB();
      const transactionsCollection = db.collection('transactions');

      // Build query
      const query: any = { userId: user.id };
      if (type) {
        query.type = type;
      }

      // Get transactions with pagination
      const [transactions, total] = await Promise.all([
        transactionsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        transactionsCollection.countDocuments(query),
      ]);

      logger.info(
        { userId: user.id, count: transactions.length, page, limit },
        'Fetched transaction history'
      );

      return ResponseHelper.paginated(c, transactions, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching transactions');
      return ResponseHelper.serverError(c, 'Failed to fetch transactions');
    }
  }

  // Get wallet statistics
  static async getStatistics(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');
      const transactionsCollection = db.collection('transactions');

      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      // Get transaction counts by type
      const transactionStats = await transactionsCollection
        .aggregate([
          { $match: { userId: user.id, status: 'completed' } },
          {
            $group: {
              _id: '$type',
              count: { $sum: 1 },
              totalAmount: { $sum: '$amount' },
            },
          },
        ])
        .toArray();

      const statistics = {
        balance: wallet.balance,
        totalDeposits: wallet.totalDeposits,
        totalWithdrawals: wallet.totalWithdrawals,
        totalSpent: wallet.totalSpent,
        currency: wallet.currency,
        transactionStats: transactionStats.map((stat: any) => ({
          type: stat._id,
          count: stat.count,
          totalAmount: stat.totalAmount,
        })),
      };

      logger.info({ userId: user.id }, 'Fetched wallet statistics');

      return ResponseHelper.ok(c, { statistics });
    } catch (error) {
      logger.error({ error }, 'Error fetching statistics');
      return ResponseHelper.serverError(c, 'Failed to fetch statistics');
    }
  }

  // Initialize deposit (Paystack payment)
  static async initializeDeposit(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { amount } = body;

      // Validate amount
      if (!amount || amount <= 0) {
        return ResponseHelper.badRequest(c, 'Invalid amount. Amount must be greater than 0');
      }

      // Minimum deposit: ₦100
      if (amount < 100) {
        return ResponseHelper.badRequest(c, 'Minimum deposit amount is ₦100');
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      // Check if wallet exists
      const wallet = await walletsCollection.findOne({ userId: user.id });
      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      // Generate unique reference
      const reference = PaystackService.generateReference('DEP');

      // Convert amount to kobo
      const amountInKobo = PaystackService.nairaToKobo(amount);

      // Initialize Paystack payment
      const paystackResponse = await PaystackService.initializePayment({
        email: user.email,
        amount: amountInKobo,
        reference,
        callback_url: `${process.env.FRONTEND_URL}/wallet/verify-deposit`,
        metadata: {
          userId: user.id,
          walletId: wallet.id,
          type: 'deposit',
        },
      });

      // Create pending transaction
      const transactionsCollection = db.collection('transactions');
      const transaction = {
        id: crypto.randomUUID(),
        walletId: wallet.id,
        userId: user.id,
        type: 'deposit',
        amount,
        balanceBefore: wallet.balance,
        balanceAfter: wallet.balance, // Will be updated on verification
        status: 'pending',
        reference,
        description: `Wallet deposit of ₦${amount.toLocaleString()}`,
        metadata: {
          paystackReference: reference,
          authorizationUrl: paystackResponse.data.authorization_url,
          accessCode: paystackResponse.data.access_code,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await transactionsCollection.insertOne(transaction);

      logger.info(
        { userId: user.id, amount, reference },
        'Deposit initialization successful'
      );

      return ResponseHelper.ok(c, {
        message: 'Deposit initialized successfully',
        authorizationUrl: paystackResponse.data.authorization_url,
        reference,
        amount,
      });
    } catch (error: any) {
      logger.error({ error }, 'Error initializing deposit');
      return ResponseHelper.serverError(c, error.message || 'Failed to initialize deposit');
    }
  }

  // Verify deposit (after Paystack payment)
  static async verifyDeposit(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const { reference } = c.req.param();

      if (!reference) {
        return ResponseHelper.badRequest(c, 'Payment reference is required');
      }

      const db = await getDB();
      const transactionsCollection = db.collection('transactions');
      const walletsCollection = db.collection('wallets');

      // Find transaction
      const transaction = await transactionsCollection.findOne({
        reference,
        userId: user.id,
        type: 'deposit',
      });

      if (!transaction) {
        return ResponseHelper.notFound(c, 'Transaction not found');
      }

      // Check if already verified
      if (transaction.status === 'completed') {
        return ResponseHelper.ok(c, {
          message: 'Deposit already verified',
          transaction,
        });
      }

      // Verify payment with Paystack
      const paystackResponse = await PaystackService.verifyPayment(reference);

      if (!paystackResponse.status || paystackResponse.data.status !== 'success') {
        // Update transaction as failed
        await transactionsCollection.updateOne(
          { id: transaction.id },
          {
            $set: {
              status: 'failed',
              metadata: {
                ...transaction.metadata,
                paystackResponse: paystackResponse.data,
              },
              updatedAt: new Date(),
            },
          }
        );

        return ResponseHelper.badRequest(c, 'Payment verification failed');
      }

      // Get wallet
      const wallet = await walletsCollection.findOne({ userId: user.id });
      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      // Convert amount from kobo to naira
      const amountInNaira = PaystackService.koboToNaira(paystackResponse.data.amount);

      // Update wallet balance
      const newBalance = wallet.balance + amountInNaira;
      const newTotalDeposits = wallet.totalDeposits + amountInNaira;

      await walletsCollection.updateOne(
        { id: wallet.id },
        {
          $set: {
            balance: newBalance,
            totalDeposits: newTotalDeposits,
            updatedAt: new Date(),
          },
        }
      );

      // Update transaction
      await transactionsCollection.updateOne(
        { id: transaction.id },
        {
          $set: {
            status: 'completed',
            balanceAfter: newBalance,
            metadata: {
              ...transaction.metadata,
              paystackResponse: paystackResponse.data,
              verifiedAt: new Date(),
            },
            updatedAt: new Date(),
          },
        }
      );

      logger.info(
        {
          userId: user.id,
          amount: amountInNaira,
          reference,
          newBalance,
        },
        'Deposit verified and wallet credited'
      );

      return ResponseHelper.ok(c, {
        message: 'Deposit successful',
        amount: amountInNaira,
        newBalance,
        transaction: {
          ...transaction,
          status: 'completed',
          balanceAfter: newBalance,
        },
      });
    } catch (error: any) {
      logger.error({ error }, 'Error verifying deposit');
      return ResponseHelper.serverError(c, error.message || 'Failed to verify deposit');
    }
  }

  // Paystack webhook handler
  static async paystackWebhook(c: Context) {
    try {
      const body = await c.req.json();
      const event = body.event;
      const data = body.data;

      logger.info({ event, reference: data.reference }, 'Paystack webhook received');

      // Verify webhook signature (optional but recommended)
      const signature = c.req.header('x-paystack-signature');
      // TODO: Implement signature verification for production

      if (event === 'charge.success') {
        const reference = data.reference;
        const db = await getDB();
        const transactionsCollection = db.collection('transactions');
        const walletsCollection = db.collection('wallets');

        // Find transaction
        const transaction = await transactionsCollection.findOne({
          reference,
          type: 'deposit',
          status: 'pending',
        });

        if (!transaction) {
          logger.warn({ reference }, 'Transaction not found for webhook');
          return ResponseHelper.ok(c, { message: 'Transaction not found' });
        }

        // Get wallet
        const wallet = await walletsCollection.findOne({ id: transaction.walletId });
        if (!wallet) {
          logger.error({ walletId: transaction.walletId }, 'Wallet not found for webhook');
          return ResponseHelper.ok(c, { message: 'Wallet not found' });
        }

        // Convert amount from kobo to naira
        const amountInNaira = PaystackService.koboToNaira(data.amount);

        // Update wallet balance
        const newBalance = wallet.balance + amountInNaira;
        const newTotalDeposits = wallet.totalDeposits + amountInNaira;

        await walletsCollection.updateOne(
          { id: wallet.id },
          {
            $set: {
              balance: newBalance,
              totalDeposits: newTotalDeposits,
              updatedAt: new Date(),
            },
          }
        );

        // Update transaction
        await transactionsCollection.updateOne(
          { id: transaction.id },
          {
            $set: {
              status: 'completed',
              balanceAfter: newBalance,
              metadata: {
                ...transaction.metadata,
                webhookData: data,
                verifiedAt: new Date(),
              },
              updatedAt: new Date(),
            },
          }
        );

        logger.info(
          {
            userId: transaction.userId,
            amount: amountInNaira,
            reference,
            newBalance,
          },
          'Deposit verified via webhook and wallet credited'
        );
      }

      return ResponseHelper.ok(c, { message: 'Webhook processed' });
    } catch (error) {
      logger.error({ error }, 'Error processing Paystack webhook');
      return ResponseHelper.serverError(c, 'Failed to process webhook');
    }
  }
}
