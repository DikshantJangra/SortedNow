import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';

export class WalletController {
  // Create wallet for new user
  static async createWallet(userId: string, userEmail: string) {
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
        const createResult = await WalletController.createWallet(user.id, user.email);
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

  // Get transaction by ID
  static async getTransactionById(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const transactionId = c.req.param('id');

      const db = await getDB();
      const transactionsCollection = db.collection('transactions');

      const transaction = await transactionsCollection.findOne({
        id: transactionId,
        userId: user.id,
      });

      if (!transaction) {
        return ResponseHelper.notFound(c, 'Transaction not found');
      }

      logger.info({ userId: user.id, transactionId }, 'Fetched transaction details');

      return ResponseHelper.ok(c, { transaction });
    } catch (error) {
      logger.error({ error }, 'Error fetching transaction');
      return ResponseHelper.serverError(c, 'Failed to fetch transaction');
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
}
