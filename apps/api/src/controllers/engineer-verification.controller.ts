import { Context } from 'hono';
import { EngineerProfileController } from './engineer/profile.controller.js';
import { EngineerBookingController } from './engineer/booking.controller.js';
import { EngineerAdminController } from './engineer/admin.controller.js';
import { GuarantorController } from './engineer/guarantor.controller.js';

/**
 * Main Engineer Verification Controller
 * This controller aggregates all engineer-related functionality from separate modules
 */
export class EngineerVerificationController {
  // Profile management methods
  static async completeProfile(c: Context) {
    return EngineerProfileController.completeProfile(c);
  }

  static async updateLocation(c: Context) {
    return EngineerProfileController.updateLocation(c);
  }

  // Booking management methods
  static async getMyBookings(c: Context) {
    return EngineerBookingController.getMyBookings(c);
  }

  static async getBookingDetails(c: Context) {
    return EngineerBookingController.getBookingDetails(c);
  }

  static async updateBookingStatus(c: Context) {
    return EngineerBookingController.updateBookingStatus(c);
  }

  // Admin methods
  static async getPendingVerifications(c: Context) {
    return EngineerAdminController.getPendingVerifications(c);
  }

  static async approveEngineer(c: Context) {
    return EngineerAdminController.approveEngineer(c);
  }

  static async rejectEngineer(c: Context) {
    return EngineerAdminController.rejectEngineer(c);
  }

  // Guarantor methods
  static async verifyGuarantor(c: Context) {
    return GuarantorController.verifyGuarantor(c);
  }

  static async updateGuarantorEmail(c: Context) {
    return GuarantorController.updateGuarantorEmail(c);
  }

  static async resendGuarantorVerification(c: Context) {
    return GuarantorController.resendGuarantorVerification(c);
  }
}
