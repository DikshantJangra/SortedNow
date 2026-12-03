import axios from 'axios';
import { logger } from './logger.js';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || '';
const PAYSTACK_BASE_URL = 'https://api.paystack.co';

const paystackClient = axios.create({
  baseURL: PAYSTACK_BASE_URL,
  headers: {
    Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
    'Content-Type': 'application/json',
  },
});

export interface InitializePaymentParams {
  email: string;
  amount: number; // in kobo (₦1 = 100 kobo)
  reference: string;
  callback_url?: string;
  metadata?: Record<string, any>;
}

export interface InitializePaymentResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

export interface VerifyPaymentResponse {
  status: boolean;
  message: string;
  data: {
    id: number;
    domain: string;
    status: 'success' | 'failed' | 'abandoned';
    reference: string;
    amount: number;
    message: string | null;
    gateway_response: string;
    paid_at: string;
    created_at: string;
    channel: string;
    currency: string;
    ip_address: string;
    metadata: Record<string, any>;
    customer: {
      id: number;
      email: string;
      customer_code: string;
    };
  };
}

export class PaystackService {
  // Initialize payment transaction
  static async initializePayment(params: InitializePaymentParams): Promise<InitializePaymentResponse> {
    try {
      logger.info({ reference: params.reference, amount: params.amount }, 'Initializing Paystack payment');

      const response = await paystackClient.post<InitializePaymentResponse>('/transaction/initialize', {
        email: params.email,
        amount: params.amount,
        reference: params.reference,
        callback_url: params.callback_url,
        metadata: params.metadata,
      });

      logger.info({ reference: params.reference, status: response.data.status }, 'Paystack payment initialized');

      return response.data;
    } catch (error: any) {
      logger.error({ error: error.response?.data || error.message }, 'Error initializing Paystack payment');
      throw new Error(error.response?.data?.message || 'Failed to initialize payment');
    }
  }

  // Verify payment transaction
  static async verifyPayment(reference: string): Promise<VerifyPaymentResponse> {
    try {
      logger.info({ reference }, 'Verifying Paystack payment');

      const response = await paystackClient.get<VerifyPaymentResponse>(`/transaction/verify/${reference}`);

      logger.info(
        {
          reference,
          status: response.data.data.status,
          amount: response.data.data.amount,
        },
        'Paystack payment verified'
      );

      return response.data;
    } catch (error: any) {
      logger.error({ error: error.response?.data || error.message, reference }, 'Error verifying Paystack payment');
      throw new Error(error.response?.data?.message || 'Failed to verify payment');
    }
  }

  // Convert Naira to Kobo (Paystack uses kobo)
  static nairaToKobo(naira: number): number {
    return Math.round(naira * 100);
  }

  // Convert Kobo to Naira
  static koboToNaira(kobo: number): number {
    return kobo / 100;
  }

  // Generate unique payment reference
  static generateReference(prefix: string = 'PAY'): string {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000000);
    return `${prefix}-${timestamp}-${random}`;
  }
}
