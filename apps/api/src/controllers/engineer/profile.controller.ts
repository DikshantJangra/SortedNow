import { Context } from 'hono';
import { getDB } from '../../db/index.js';
import { logger } from '../../lib/logger.js';
import { ResponseHelper } from '../../lib/response.js';
import { PaystackIdentityService } from '../../lib/paystack-identity.js';
import { GuarantorController } from './guarantor.controller.js';

export class EngineerProfileController {
    // Complete engineer verification/profile (authenticated engineer)
    static async completeProfile(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            const body = await c.req.json();
            const {
                // Professional profile
                primarySpecialty,
                category,
                yearsOfExperience,
                idType,
                idNumber,
                idDocument,
                assignedServices,
                aboutMe,
                // Location
                location,
                // Payment setup
                bankDetails,
                // Guarantor information
                guarantor,
            } = body;

            // Validate required fields
            const requiredFields = [
                'primarySpecialty',
                'category',
                'yearsOfExperience',
                'idType',
                'idNumber',
                'idDocument',
                'location',
                'bankDetails',
            ];

            const validationError = ResponseHelper.validateRequired(body, requiredFields);
            if (validationError) {
                return ResponseHelper.badRequest(c, validationError);
            }

            // Validate location fields
            if (!location.state || !location.city || !location.streetAddress || !location.nearestLandmark) {
                return ResponseHelper.badRequest(
                    c,
                    'Location must include state, city, streetAddress, and nearestLandmark'
                );
            }

            // Validate GPS coordinates if provided
            if (location.latitude !== undefined && location.longitude !== undefined) {
                if (typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
                    return ResponseHelper.badRequest(c, 'GPS coordinates must be numbers');
                }
            }

            // Validate bank details
            if (!bankDetails.accountName || !bankDetails.bankName || !bankDetails.accountNumber) {
                return ResponseHelper.badRequest(
                    c,
                    'Bank details must include accountName, bankName, and accountNumber'
                );
            }

            // Verify bank account with Paystack
            let bankVerificationResult: any = null;
            let bankVerificationStatus = 'pending';

            logger.info({ accountNumber: bankDetails.accountNumber.substring(0, 3) + '***', userId: user.id }, 'Starting bank account verification');

            // Get database connection early for potential user name update
            const db = await getDB();

            try {
                // Get bank code from bank name
                const banks = await PaystackIdentityService.getBanks();
                const bank = banks.find(b =>
                    b.name.toLowerCase().includes(bankDetails.bankName.toLowerCase()) ||
                    bankDetails.bankName.toLowerCase().includes(b.name.toLowerCase())
                );

                if (!bank) {
                    return ResponseHelper.badRequest(
                        c,
                        `Bank "${bankDetails.bankName}" not found. Please provide a valid Nigerian bank name.`
                    );
                }

                bankVerificationResult = await PaystackIdentityService.verifyBankAccount(
                    bankDetails.accountNumber,
                    bank.code
                );

                if (bankVerificationResult.status) {
                    const verifiedAccountName = bankVerificationResult.data?.account_name;

                    // Check if account name matches user name (fuzzy match)
                    const userNameLower = user.name.toLowerCase().replace(/\s+/g, '');
                    const accountNameLower = verifiedAccountName.toLowerCase().replace(/\s+/g, '');

                    if (userNameLower.includes(accountNameLower) || accountNameLower.includes(userNameLower)) {
                        bankVerificationStatus = 'verified';
                        logger.info({
                            accountNumber: bankDetails.accountNumber.substring(0, 3) + '***',
                            accountName: verifiedAccountName,
                            userId: user.id
                        }, 'Bank account verified successfully');
                    } else {
                        // If names don't match, update user's profile name with verified account name
                        bankVerificationStatus = 'verified';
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
                } else {
                    bankVerificationStatus = 'failed';
                    logger.warn({
                        accountNumber: bankDetails.accountNumber.substring(0, 3) + '***',
                        message: bankVerificationResult.message,
                        userId: user.id
                    }, 'Bank account verification failed');

                    // Check if it's a test mode limit error
                    const isTestLimitError = bankVerificationResult.message?.includes('Test mode daily limit') ||
                        bankVerificationResult.message?.includes('test bank codes');

                    if (isTestLimitError) {
                        return ResponseHelper.badRequest(
                            c,
                            `Test mode limit reached. For testing, use bank code "001" (Test Bank) with any 10-digit account number. Or upgrade to live mode for unlimited verifications.`
                        );
                    }

                    return ResponseHelper.badRequest(
                        c,
                        `Bank account verification failed: ${bankVerificationResult.message}. Please check your account number and try again.`
                    );
                }
            } catch (error: any) {
                logger.error({ error, userId: user.id }, 'Bank account verification error');
                return ResponseHelper.serverError(c, 'Failed to verify bank account. Please try again.');
            }

            // Validate years of experience
            const validExperience = ['1-3', '4-7', '8-12', '13+'];
            if (!validExperience.includes(yearsOfExperience)) {
                return ResponseHelper.badRequest(c, 'Years of experience must be one of: 1-3, 4-7, 8-12, 13+');
            }

            // Validate ID type
            const isProduction = process.env.NODE_ENV === 'production';
            const validIdTypes = isProduction
                ? ['BVN'] // Production: only BVN
                : ['NIN', 'BVN', 'Passport']; // Development/Test: NIN, BVN, and Passport

            if (!validIdTypes.includes(idType)) {
                const allowedTypes = validIdTypes.join(', ');
                return ResponseHelper.badRequest(
                    c,
                    `ID type must be one of: ${allowedTypes}. ${isProduction && (idType === 'Passport' || idType === 'NIN') ? 'NIN and Passport verification are only available in development/test mode.' : ''}`
                );
            }

            // Verify ID with Paystack Identity (for NIN and BVN only)
            let idVerificationResult: any = null;
            let idVerificationStatus = 'pending'; // pending, verified, failed, manual_review

            if ((idType === 'Passport' || idType === 'NIN') && !isProduction) {
                // Development/Test mode: Auto-verify Passport and NIN for testing purposes
                idVerificationStatus = 'verified';
                idVerificationResult = {
                    status: true,
                    message: `${idType} verified (test mode)`,
                    data: {
                        id_number: idNumber,
                        id_type: idType,
                        verified: true,
                    },
                };
                logger.info({ idType, userId: user.id }, `${idType} auto-verified in development/test mode`);
            } else if (idType === 'BVN') {
                logger.info({ idType, userId: user.id }, 'Starting BVN verification with Paystack');

                // Extract first and last name from user.name
                const nameParts = user.name.split(' ');
                const firstName = nameParts[0];
                const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

                try {
                    // BVN verification requires bank account details
                    const banks = await PaystackIdentityService.getBanks();
                    const bank = banks.find(b =>
                        b.name.toLowerCase().includes(bankDetails.bankName.toLowerCase()) ||
                        bankDetails.bankName.toLowerCase().includes(b.name.toLowerCase())
                    );

                    if (!bank) {
                        return ResponseHelper.badRequest(
                            c,
                            `Bank "${bankDetails.bankName}" not found for BVN verification. Please provide a valid Nigerian bank name.`
                        );
                    }

                    idVerificationResult = await PaystackIdentityService.verifyBVN(
                        idNumber,
                        firstName,
                        lastName,
                        bankDetails.accountNumber,
                        bank.code
                    );

                    if (idVerificationResult.status) {
                        idVerificationStatus = 'verified';
                        logger.info({ idType, userId: user.id }, 'BVN verification successful');
                    } else {
                        idVerificationStatus = 'failed';
                        logger.warn({ idType, userId: user.id, message: idVerificationResult.message }, 'BVN verification failed');

                        // Return error if verification fails
                        return ResponseHelper.badRequest(
                            c,
                            `BVN verification failed: ${idVerificationResult.message}. Please check your BVN and try again.`
                        );
                    }
                } catch (error: any) {
                    logger.error({ error, idType, userId: user.id }, 'BVN verification error');
                    idVerificationStatus = 'manual_review';
                    // Continue with manual review instead of failing
                }
            }

            const engineersCollection = db.collection('engineers');

            // Check if engineer profile already exists
            const existingEngineer = await engineersCollection.findOne({ userId: user.id });

            if (existingEngineer) {
                // Update existing engineer profile
                await engineersCollection.updateOne(
                    { userId: user.id },
                    {
                        $set: {
                            primarySpecialty,
                            category,
                            yearsOfExperience,
                            idType,
                            idNumber,
                            idDocument,
                            idVerification: {
                                status: idVerificationStatus,
                                verifiedAt: idVerificationStatus === 'verified' ? new Date() : null,
                                verificationData: idVerificationResult?.data || null,
                                verificationMessage: idVerificationResult?.message || null,
                            },
                            location: {
                                state: location.state,
                                city: location.city,
                                streetAddress: location.streetAddress,
                                nearestLandmark: location.nearestLandmark,
                                latitude: location.latitude || null,
                                longitude: location.longitude || null,
                            },
                            bankDetails: {
                                accountName: bankVerificationResult.data?.account_name || bankDetails.accountName,
                                bankName: bankDetails.bankName,
                                accountNumber: bankDetails.accountNumber,
                                bankCode: bankVerificationResult.data?.bank_code || null,
                                verified: bankVerificationStatus === 'verified',
                                verifiedAt: bankVerificationStatus === 'verified' ? new Date() : null,
                            },
                            guarantor: guarantor || null,
                            aboutMe: aboutMe || null,
                            assignedServices: Array.isArray(assignedServices) ? assignedServices : (assignedServices ? [assignedServices] : []),
                            isVerified: false, // Admin needs to verify
                            verificationStatus: 'pending',
                            updatedAt: new Date(),
                        },
                    }
                );

                const updatedEngineer = await engineersCollection.findOne({ userId: user.id });

                logger.info({ userId: user.id, engineerId: existingEngineer.id }, 'Engineer profile updated');

                return ResponseHelper.ok(
                    c,
                    { engineer: updatedEngineer },
                    idVerificationStatus === 'verified'
                        ? 'Profile updated and ID verified successfully. Awaiting admin approval.'
                        : 'Profile updated successfully. Awaiting admin verification.'
                );
            } else {
                // Create new engineer profile
                const newEngineer = {
                    id: crypto.randomUUID(),
                    userId: user.id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone || null,
                    image: user.image || null,
                    primarySpecialty,
                    category,
                    yearsOfExperience,
                    idType,
                    idNumber,
                    idDocument,
                    idVerification: {
                        status: idVerificationStatus,
                        verifiedAt: idVerificationStatus === 'verified' ? new Date() : null,
                        verificationData: idVerificationResult?.data || null,
                        verificationMessage: idVerificationResult?.message || null,
                    },
                    location: {
                        state: location.state,
                        city: location.city,
                        streetAddress: location.streetAddress,
                        nearestLandmark: location.nearestLandmark,
                        latitude: location.latitude || null,
                        longitude: location.longitude || null,
                    },
                    bankDetails: {
                        accountName: bankVerificationResult.data?.account_name || bankDetails.accountName,
                        bankName: bankDetails.bankName,
                        accountNumber: bankDetails.accountNumber,
                        bankCode: bankVerificationResult.data?.bank_code || null,
                        verified: bankVerificationStatus === 'verified',
                        verifiedAt: bankVerificationStatus === 'verified' ? new Date() : null,
                    },
                    guarantor: guarantor || null,
                    aboutMe: aboutMe || null,
                    assignedServices: Array.isArray(assignedServices) ? assignedServices : (assignedServices ? [assignedServices] : []),
                    rating: 0,
                    completedJobs: 0,
                    isOnline: false,
                    isActive: false, // Admin needs to activate
                    isVerified: false, // Admin needs to verify
                    verificationStatus: 'pending',
                    guarantorVerification: {
                        verified: false,
                        verifiedAt: null,
                    },
                    lastActiveAt: new Date(),
                    createdAt: new Date(),
                    updatedAt: new Date(),
                };

                await engineersCollection.insertOne(newEngineer);

                // Send guarantor verification email if guarantor info provided
                if (guarantor && guarantor.email && guarantor.name) {
                    await GuarantorController.sendGuarantorVerification(
                        newEngineer.id,
                        guarantor.email,
                        guarantor.name,
                        user.name
                    );
                }

                logger.info({ userId: user.id, engineerId: newEngineer.id }, 'Engineer profile created');

                return ResponseHelper.created(
                    c,
                    { engineer: newEngineer },
                    idVerificationStatus === 'verified'
                        ? 'Profile submitted and ID verified successfully. Awaiting admin approval.'
                        : 'Profile submitted successfully. Awaiting admin verification.'
                );
            }
        } catch (error) {
            logger.error({ error }, 'Error completing engineer profile');
            return ResponseHelper.serverError(c, 'Failed to complete profile');
        }
    }
    // Update engineer services only (lightweight - no full wizard validation)
    static async updateServices(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            const body = await c.req.json();
            const { category, assignedServices } = body;

            if (!category) {
                return ResponseHelper.badRequest(c, 'category is required');
            }

            if (!Array.isArray(assignedServices) || assignedServices.length === 0) {
                return ResponseHelper.badRequest(c, 'assignedServices must be a non-empty array');
            }

            const db = await getDB();
            const engineersCollection = db.collection('engineers');
            const categoriesCollection = db.collection('categories');

            // Verify engineer record exists
            const engineer = await engineersCollection.findOne({ userId: user.id });
            if (!engineer) {
                return ResponseHelper.forbidden(c, 'Engineer profile not found. Please complete the setup wizard first.');
            }

            // Verify category exists
            const categoryDoc = await categoriesCollection.findOne({ id: category });
            if (!categoryDoc) {
                return ResponseHelper.notFound(c, 'Category not found');
            }

            await engineersCollection.updateOne(
                { userId: user.id },
                {
                    $set: {
                        category,
                        assignedServices,
                        updatedAt: new Date(),
                    },
                }
            );

            const updated = await engineersCollection.findOne({ userId: user.id });

            logger.info({ userId: user.id, category, serviceCount: assignedServices.length }, 'Engineer services updated');

            return ResponseHelper.ok(c, { engineer: updated }, 'Services updated successfully');
        } catch (error) {
            logger.error({ error }, 'Error updating engineer services');
            return ResponseHelper.serverError(c, 'Failed to update services');
        }
    }

    // Update engineer location (authenticated engineer)
    static async updateLocation(c: Context) {
        try {
            const user = c.get('user');

            if (!user) {
                return ResponseHelper.unauthorized(c);
            }

            const body = await c.req.json();
            const { latitude, longitude } = body;

            // Validate coordinates
            if (typeof latitude !== 'number' || typeof longitude !== 'number') {
                return ResponseHelper.badRequest(c, 'Latitude and longitude must be numbers');
            }

            if (latitude < -90 || latitude > 90) {
                return ResponseHelper.badRequest(c, 'Latitude must be between -90 and 90');
            }

            if (longitude < -180 || longitude > 180) {
                return ResponseHelper.badRequest(c, 'Longitude must be between -180 and 180');
            }

            const db = await getDB();
            const engineersCollection = db.collection('engineers');

            // Verify user is an engineer
            const engineer = await engineersCollection.findOne({ userId: user.id });
            if (!engineer) {
                return ResponseHelper.forbidden(c, 'Only engineers can update location');
            }

            // Update location
            await engineersCollection.updateOne(
                { userId: user.id },
                {
                    $set: {
                        'location.latitude': latitude,
                        'location.longitude': longitude,
                        lastActiveAt: new Date(),
                        updatedAt: new Date(),
                    },
                }
            );

            logger.info(
                { userId: user.id, engineerId: engineer.id, latitude, longitude },
                'Engineer location updated'
            );

            return ResponseHelper.ok(c, {
                location: { latitude, longitude },
                lastActiveAt: new Date(),
            }, 'Location updated successfully');
        } catch (error) {
            logger.error({ error }, 'Error updating location');
            return ResponseHelper.serverError(c, 'Failed to update location');
        }
    }
}
