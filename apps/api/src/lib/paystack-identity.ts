import axios from 'axios';
import { logger } from './logger.js';

const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_BASE_URL = 'https://api.paystack.co';

interface VerificationResponse {
    status: boolean;
    message: string;
    data: any;
}

export class PaystackIdentityService {
    private static headers = {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        'Content-Type': 'application/json',
    };

    /**
     * Verify NIN (National Identity Number)
     * Note: Paystack's NIN verification endpoint may vary
     * Check documentation at https://paystack.com/docs/identity-verification/
     */
    static async verifyNIN(nin: string, firstName?: string, lastName?: string): Promise<VerificationResponse> {
        try {
            logger.info({
                nin: nin.substring(0, 4) + '***',
                firstName,
                lastName
            }, 'Verifying NIN with Paystack');

            const payload: any = {
                nin,
                first_name: firstName,
                last_name: lastName,
            };

            logger.info({
                url: `${PAYSTACK_BASE_URL}/nin/match`,
                payload: { nin: nin.substring(0, 4) + '***', first_name: firstName, last_name: lastName }
            }, 'Sending NIN verification request');

            const response = await axios.post(
                `${PAYSTACK_BASE_URL}/nin/match`,
                payload,
                { headers: this.headers }
            );

            logger.info({
                nin: nin.substring(0, 4) + '***',
                verified: response.data.status,
                responseData: JSON.stringify(response.data).substring(0, 200)
            }, 'NIN verification completed');

            return response.data;
        } catch (error: any) {
            logger.error({
                error: error.response?.data || error.message,
                status: error.response?.status,
                statusText: error.response?.statusText,
                nin: nin.substring(0, 4) + '***',
                url: `${PAYSTACK_BASE_URL}/nin/match`,
                fullError: error.message
            }, 'NIN verification failed');

            return {
                status: false,
                message: error.response?.data?.message || error.message || 'NIN verification failed',
                data: null,
            };
        }
    }

    /**
     * Verify BVN (Bank Verification Number)
     * Endpoint: POST /bvn/match
     * Requires: bvn, account_number, bank_code, first_name, last_name
     * Note: This endpoint requires a bank account linked to the BVN
     */
    static async verifyBVN(
        bvn: string,
        firstName?: string,
        lastName?: string,
        accountNumber?: string,
        bankCode?: string
    ): Promise<VerificationResponse> {
        try {
            logger.info({
                bvn: bvn.substring(0, 3) + '***',
                firstName,
                lastName,
                hasAccountNumber: !!accountNumber,
                hasBankCode: !!bankCode
            }, 'Verifying BVN with Paystack');

            // BVN match requires account number and bank code
            if (!accountNumber || !bankCode) {
                return {
                    status: false,
                    message: 'BVN verification requires account number and bank code',
                    data: null,
                };
            }

            // Test mode bypass: bank code 001 = Test Bank, auto-verify
            if (bankCode === '001') {
                logger.info({ bvn: bvn.substring(0, 3) + '***' }, 'BVN auto-verified in test mode (Test Bank 001)');
                return {
                    status: true,
                    message: 'BVN verified (test mode)',
                    data: {
                        bvn: bvn,
                        first_name: firstName,
                        last_name: lastName,
                        verified: true,
                    },
                };
            }

            const payload = {
                bvn,
                account_number: accountNumber,
                bank_code: bankCode,
                first_name: firstName || '',
                last_name: lastName || '',
            };

            logger.info({
                url: `${PAYSTACK_BASE_URL}/bvn/match`,
                payload: {
                    bvn: bvn.substring(0, 3) + '***',
                    account_number: accountNumber?.substring(0, 3) + '***',
                    bank_code: bankCode,
                    first_name: firstName,
                    last_name: lastName
                }
            }, 'Sending BVN verification request');

            const response = await axios.post(
                `${PAYSTACK_BASE_URL}/bvn/match`,
                payload,
                { headers: this.headers }
            );

            logger.info({
                bvn: bvn.substring(0, 3) + '***',
                verified: response.data.status,
                responseData: JSON.stringify(response.data).substring(0, 200)
            }, 'BVN verification completed');

            return response.data;
        } catch (error: any) {
            logger.error({
                error: error.response?.data || error.message,
                status: error.response?.status,
                statusText: error.response?.statusText,
                bvn: bvn.substring(0, 3) + '***',
                url: `${PAYSTACK_BASE_URL}/bvn/match`,
                fullError: error.message
            }, 'BVN verification failed');

            return {
                status: false,
                message: error.response?.data?.message || error.message || 'BVN verification failed',
                data: null,
            };
        }
    }

    /**
     * Verify Bank Account
     * Cost: ₦100 per verification
     */
    static async verifyBankAccount(accountNumber: string, bankCode: string): Promise<VerificationResponse> {
        try {
            logger.info({
                accountNumber: accountNumber.substring(0, 3) + '***',
                bankCode,
                url: `${PAYSTACK_BASE_URL}/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`
            }, 'Verifying bank account');

            const response = await axios.get(
                `${PAYSTACK_BASE_URL}/bank/resolve?account_number=${accountNumber}&bank_code=${bankCode}`,
                { headers: this.headers }
            );

            logger.info({
                accountNumber: accountNumber.substring(0, 3) + '***',
                accountName: response.data.data?.account_name,
                status: response.data.status
            }, 'Bank account verified');

            return response.data;
        } catch (error: any) {
            logger.error({
                error: error.response?.data || error.message,
                errorMessage: error.response?.data?.message,
                accountNumber: accountNumber.substring(0, 3) + '***',
                bankCode,
                status: error.response?.status
            }, 'Bank account verification failed');

            return {
                status: false,
                message: error.response?.data?.message || 'Bank account verification failed',
                data: null,
            };
        }
    }

    /**
     * Get list of supported banks
     */
    static async getBanks(): Promise<any[]> {
        try {
            logger.info('Fetching banks from Paystack API');

            const response = await axios.get(
                `${PAYSTACK_BASE_URL}/bank`,
                { headers: this.headers }
            );

            logger.info({
                status: response.status,
                dataExists: !!response.data,
                responseKeys: Object.keys(response.data || {}),
                dataType: typeof response.data?.data,
                dataIsArray: Array.isArray(response.data?.data),
                banksCount: response.data?.data?.length || 0,
                fullResponse: JSON.stringify(response.data).substring(0, 500)
            }, 'Paystack banks API response');

            let banks = response.data.data || [];

            // Add test bank in development/test mode (when using test secret key)
            const isTestMode = PAYSTACK_SECRET_KEY?.startsWith('sk_test_');
            if (isTestMode) {
                const testBank = {
                    name: 'Test Bank',
                    code: '001',
                    slug: 'test-bank',
                    active: true,
                    country: 'Nigeria',
                    currency: 'NGN',
                    type: 'nuban',
                    is_test: true
                };

                // Add test bank at the beginning of the list
                banks = [testBank, ...banks];

                logger.info('Added Test Bank (001) to banks list for test mode');
            }

            return banks;
        } catch (error: any) {
            logger.error({
                error: error.response?.data || error.message,
                status: error.response?.status,
                url: `${PAYSTACK_BASE_URL}/bank`
            }, 'Failed to fetch banks from Paystack');
            return [];
        }
    }
}
