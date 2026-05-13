import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { PaystackService } from '../lib/paystack.js';
import { PaystackIdentityService } from '../lib/paystack-identity.js';

export class WalletController {
  // Helper function to handle bank verification errors
  private static handleBankVerificationError(c: Context, verificationResult: any) {
    // Check if it's a test mode limit error
    const isTestLimitError = verificationResult.message?.includes('Test mode daily limit') ||
      verificationResult.message?.includes('test bank codes');

    if (isTestLimitError) {
      return ResponseHelper.badRequest(
        c,
        `Test mode limit reached. For testing, use bank code "001" (Test Bank) with any 10-digit account number. Or upgrade to live mode for unlimited verifications.`
      );
    }

    return ResponseHelper.badRequest(
      c,
      `Bank account verification failed: ${verificationResult.message}. Please check your account number and try again.`
    );
  }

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

  // Add bank account details
  static async addBankAccount(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { accountNumber, accountName, bankName, bankCode } = body;

      const validationError = ResponseHelper.validateRequired(
        { accountNumber, bankName },
        ['accountNumber', 'bankName']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate account number (10 digits for Nigerian banks)
      if (!/^\d{10}$/.test(accountNumber)) {
        return ResponseHelper.badRequest(c, 'Account number must be 10 digits');
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      // Verify bank account with Paystack
      logger.info({ accountNumber: accountNumber.substring(0, 3) + '***', userId: user.id }, 'Verifying bank account');

      let verifiedBankCode = bankCode;
      let verifiedAccountName = accountName;

      // If bankCode not provided, get it from bank name
      if (!bankCode) {
        const banks = await PaystackIdentityService.getBanks();
        const bank = banks.find(b =>
          b.name.toLowerCase().includes(bankName.toLowerCase()) ||
          bankName.toLowerCase().includes(b.name.toLowerCase())
        );

        if (!bank) {
          return ResponseHelper.badRequest(
            c,
            `Bank "${bankName}" not found. Please provide a valid Nigerian bank name.`
          );
        }

        verifiedBankCode = bank.code;
        logger.info({
          bankName,
          foundBankName: bank.name,
          bankCode: bank.code,
          userId: user.id
        }, 'Bank code fetched from banks list');
      }

      // Verify account with Paystack
      logger.info({
        accountNumber: accountNumber.substring(0, 3) + '***',
        bankCode: verifiedBankCode,
        bankName,
        userId: user.id
      }, 'About to verify bank account with Paystack');

      const verificationResult = await PaystackIdentityService.verifyBankAccount(
        accountNumber,
        verifiedBankCode
      );

      if (!verificationResult.status) {
        return WalletController.handleBankVerificationError(c, verificationResult);
      }

      verifiedAccountName = verificationResult.data?.account_name;

      // Check if account name matches user name (fuzzy match)
      const userNameLower = user.name.toLowerCase().replace(/\s+/g, '');
      const accountNameLower = verifiedAccountName.toLowerCase().replace(/\s+/g, '');

      // If names don't match, update user's profile name with verified account name
      if (!userNameLower.includes(accountNameLower) && !accountNameLower.includes(userNameLower)) {
        logger.info({
          oldName: user.name,
          newName: verifiedAccountName,
          userId: user.id
        }, 'Updating user profile name to match verified bank account name');

        // Update user's name in database
        const usersCollection = db.collection('user');
        await usersCollection.updateOne(
          { id: user.id },
          { $set: { name: verifiedAccountName, updatedAt: new Date() } }
        );

        // Update user object in context
        user.name = verifiedAccountName;
      }

      // Update wallet with verified bank details
      const bankDetails = {
        accountNumber,
        accountName: verifiedAccountName, // Use verified name from Paystack
        bankName,
        bankCode: verifiedBankCode,
        verified: true,
        verifiedAt: new Date(),
        addedAt: new Date(),
      };

      await walletsCollection.updateOne(
        { id: wallet.id },
        {
          $set: {
            bankDetails,
            updatedAt: new Date(),
          },
        }
      );

      logger.info({
        userId: user.id,
        bankName,
        accountName: verifiedAccountName
      }, 'Bank account verified and added successfully');

      return ResponseHelper.ok(c, { bankDetails }, 'Bank account verified and added successfully');
    } catch (error) {
      logger.error({ error }, 'Error adding bank account');
      return ResponseHelper.serverError(c, 'Failed to add bank account');
    }
  }

  // Get bank account details
  static async getBankAccount(c: Context) {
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

      const bankDetails = wallet.bankDetails || null;

      logger.info({ userId: user.id, hasBankDetails: !!bankDetails }, 'Fetched bank account details');

      return ResponseHelper.ok(c, { bankDetails });
    } catch (error) {
      logger.error({ error }, 'Error fetching bank account');
      return ResponseHelper.serverError(c, 'Failed to fetch bank account');
    }
  }

  // Get list of Nigerian banks
  static async getBanks(c: Context) {
    try {

      const banks = await PaystackIdentityService.getBanks();

      logger.info({
        banksReceived: banks?.length || 0,
        banksIsArray: Array.isArray(banks)
      }, 'Banks received from PaystackIdentityService');

      if (!banks || banks.length === 0) {
        logger.error('No banks returned from Paystack service');
        return ResponseHelper.serverError(c, 'Failed to fetch banks list');
      }

      // Sort banks alphabetically by name
      const sortedBanks = banks.sort((a, b) => a.name.localeCompare(b.name));

      logger.info({ count: sortedBanks.length }, 'Banks list fetched successfully');

      return ResponseHelper.ok(c, {
        banks: sortedBanks,
        count: sortedBanks.length
      }, 'Banks list fetched successfully');
    } catch (error: any) {
      logger.error({ error: error.message, stack: error.stack }, 'Error fetching banks list');
      return ResponseHelper.serverError(c, 'Failed to fetch banks list');
    }
  }

  // Update bank account details
  static async updateBankAccount(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { accountNumber, accountName, bankName, bankCode } = body;

      const validationError = ResponseHelper.validateRequired(
        { accountNumber, bankName },
        ['accountNumber', 'bankName']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate account number (10 digits for Nigerian banks)
      if (!/^\d{10}$/.test(accountNumber)) {
        return ResponseHelper.badRequest(c, 'Account number must be 10 digits');
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      // Verify bank account with Paystack
      logger.info({ accountNumber: accountNumber.substring(0, 3) + '***', userId: user.id }, 'Verifying bank account for update');

      let verifiedBankCode = bankCode;
      let verifiedAccountName = accountName;

      // If bankCode not provided, get it from bank name
      if (!bankCode) {
        const banks = await PaystackIdentityService.getBanks();
        const bank = banks.find(b =>
          b.name.toLowerCase().includes(bankName.toLowerCase()) ||
          bankName.toLowerCase().includes(b.name.toLowerCase())
        );

        if (!bank) {
          return ResponseHelper.badRequest(
            c,
            `Bank "${bankName}" not found. Please provide a valid Nigerian bank name.`
          );
        }

        verifiedBankCode = bank.code;
        logger.info({
          bankName,
          foundBankName: bank.name,
          bankCode: bank.code,
          userId: user.id
        }, 'Bank code fetched from banks list for update');
      }

      // Verify account with Paystack
      logger.info({
        accountNumber: accountNumber.substring(0, 3) + '***',
        bankCode: verifiedBankCode,
        bankName,
        userId: user.id
      }, 'About to verify bank account with Paystack for update');

      const verificationResult = await PaystackIdentityService.verifyBankAccount(
        accountNumber,
        verifiedBankCode
      );

      if (!verificationResult.status) {
        return WalletController.handleBankVerificationError(c, verificationResult);
      }

      verifiedAccountName = verificationResult.data?.account_name;

      // Check if account name matches user name (fuzzy match)
      const userNameLower = user.name.toLowerCase().replace(/\s+/g, '');
      const accountNameLower = verifiedAccountName.toLowerCase().replace(/\s+/g, '');

      // If names don't match, update user's profile name with verified account name
      if (!userNameLower.includes(accountNameLower) && !accountNameLower.includes(userNameLower)) {
        logger.info({
          oldName: user.name,
          newName: verifiedAccountName,
          userId: user.id
        }, 'Updating user profile name to match verified bank account name');

        // Update user's name in database
        const usersCollection = db.collection('user');
        await usersCollection.updateOne(
          { id: user.id },
          { $set: { name: verifiedAccountName, updatedAt: new Date() } }
        );

        // Update user object in context
        user.name = verifiedAccountName;
      }

      // Update wallet with verified bank details
      const bankDetails = {
        accountNumber,
        accountName: verifiedAccountName, // Use verified name from Paystack
        bankName,
        bankCode: verifiedBankCode,
        verified: true,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      };

      await walletsCollection.updateOne(
        { id: wallet.id },
        {
          $set: {
            bankDetails,
            updatedAt: new Date(),
          },
        }
      );

      logger.info({
        userId: user.id,
        bankName,
        accountName: verifiedAccountName
      }, 'Bank account verified and updated successfully');

      return ResponseHelper.ok(c, { bankDetails }, 'Bank account verified and updated successfully');
    } catch (error) {
      logger.error({ error }, 'Error updating bank account');
      return ResponseHelper.serverError(c, 'Failed to update bank account');
    }
  }

  // Withdraw funds (Engineers only)
  static async withdrawFunds(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      // Check if user is an engineer
      if (user.role !== 'Work as a Professional') {
        return ResponseHelper.forbidden(c, 'Only engineers can withdraw funds');
      }

      const body = await c.req.json();
      const { amount } = body;

      // Validate amount
      if (!amount || amount <= 0) {
        return ResponseHelper.badRequest(c, 'Invalid amount. Amount must be greater than 0');
      }

      // Minimum withdrawal: ₦1,000
      if (amount < 1000) {
        return ResponseHelper.badRequest(c, 'Minimum withdrawal amount is ₦1,000');
      }

      const db = await getDB();
      const walletsCollection = db.collection('wallets');

      const wallet = await walletsCollection.findOne({ userId: user.id });

      if (!wallet) {
        return ResponseHelper.notFound(c, 'Wallet not found');
      }

      // Check if bank details exist
      if (!wallet.bankDetails) {
        return ResponseHelper.badRequest(c, 'Please add bank account details before withdrawing');
      }

      // Check if sufficient balance
      if (wallet.balance < amount) {
        return ResponseHelper.badRequest(c, `Insufficient balance. Available: ₦${wallet.balance.toLocaleString()}`);
      }

      // Create withdrawal transaction
      const transactionsCollection = db.collection('transactions');
      const reference = `WTH-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

      const transaction = {
        id: crypto.randomUUID(),
        walletId: wallet.id,
        userId: user.id,
        type: 'withdrawal',
        amount,
        balanceBefore: wallet.balance,
        balanceAfter: wallet.balance - amount,
        status: 'pending',
        reference,
        description: `Withdrawal of ₦${amount.toLocaleString()} to ${wallet.bankDetails.bankName}`,
        metadata: {
          bankDetails: wallet.bankDetails,
          requestedAt: new Date(),
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await transactionsCollection.insertOne(transaction);

      // Update wallet balance
      const newBalance = wallet.balance - amount;
      const newTotalWithdrawals = wallet.totalWithdrawals + amount;

      await walletsCollection.updateOne(
        { id: wallet.id },
        {
          $set: {
            balance: newBalance,
            totalWithdrawals: newTotalWithdrawals,
            updatedAt: new Date(),
          },
        }
      );

      // Update transaction status to completed
      await transactionsCollection.updateOne(
        { id: transaction.id },
        {
          $set: {
            status: 'completed',
            metadata: {
              ...transaction.metadata,
              processedAt: new Date(),
            },
            updatedAt: new Date(),
          },
        }
      );

      logger.info(
        {
          userId: user.id,
          amount,
          reference,
          newBalance,
        },
        'Withdrawal processed successfully'
      );

      return ResponseHelper.ok(c, {
        message: 'Withdrawal successful. Funds will be transferred to your bank account within 24 hours.',
        amount,
        newBalance,
        reference,
        bankDetails: {
          accountName: wallet.bankDetails.accountName,
          accountNumber: wallet.bankDetails.accountNumber,
          bankName: wallet.bankDetails.bankName,
        },
      });
    } catch (error) {
      logger.error({ error }, 'Error processing withdrawal');
      return ResponseHelper.serverError(c, 'Failed to process withdrawal');
    }
  }

  // Top-up wallet (Customers only) - Alias for initializeDeposit
  static async topUpWallet(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      // Check if user is a customer
      if (user.role !== 'Hire a professional') {
        return ResponseHelper.forbidden(c, 'Only customers can top-up wallet');
      }

      // Call the existing deposit initialization logic
      return await WalletController.initializeDeposit(c);
    } catch (error) {
      logger.error({ error }, 'Error in wallet top-up');
      return ResponseHelper.serverError(c, 'Failed to initialize top-up');
    }
  }
}
