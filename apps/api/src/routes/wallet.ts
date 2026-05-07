import { Hono } from 'hono';
import { WalletController } from '../controllers/wallet.controller.js';

const wallet = new Hono();

// Get user wallet
wallet.get('/', WalletController.getWallet);

// Get wallet balance
wallet.get('/balance', WalletController.getBalance);

// Get wallet statistics
wallet.get('/statistics', WalletController.getStatistics);

// Get transaction history
wallet.get('/transactions', WalletController.getTransactions);

// Get transaction by ID
wallet.get('/transactions/:id', WalletController.getTransactionById);

export { wallet };
