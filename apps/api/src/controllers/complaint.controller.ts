import { Context } from 'hono';
import { getDB } from '../db/index.js';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { sendEmail } from '../lib/email/brevo.js';
import { NotificationController } from './notification.controller.js';

export class ComplaintController {
  // Create complaint (Customer only)
  static async createComplaint(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { bookingId, subject, description } = body;

      const validationError = ResponseHelper.validateRequired(
        { subject, description },
        ['subject', 'description']
      );
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      const db = await getDB();
      const complaintsCollection = db.collection('complaints');
      const bookingsCollection = db.collection('bookings');

      // If bookingId provided, verify it belongs to user
      if (bookingId) {
        const booking = await bookingsCollection.findOne({
          id: bookingId,
          customerId: user.id,
        });

        if (!booking) {
          return ResponseHelper.notFound(c, 'Booking not found or does not belong to you');
        }
      }

      // Create complaint
      const newComplaint = {
        id: crypto.randomUUID(),
        userId: user.id,
        bookingId: bookingId || null,
        subject,
        description,
        status: 'pending', // pending, in-progress, resolved, closed
        response: null,
        respondedBy: null,
        respondedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      await complaintsCollection.insertOne(newComplaint);

      logger.info({ complaintId: newComplaint.id, userId: user.id }, 'Complaint created');

      // Notify all admins of new complaint
      await NotificationController.notifyAdmins({
        type: 'disputeEscalation',
        title: 'New Complaint Submitted',
        message: `A new complaint has been submitted: "${(newComplaint as any).title || (newComplaint as any).subject || 'No title'}".`,
        relatedId: newComplaint.id,
        relatedType: 'complaint',
        actionUrl: `/complaints/${newComplaint.id}`,
      });

      return ResponseHelper.created(c, { complaint: newComplaint }, 'Complaint submitted successfully');
    } catch (error) {
      logger.error({ error }, 'Error creating complaint');
      return ResponseHelper.serverError(c, 'Failed to create complaint');
    }
  }

  // Get user complaints (Customer)
  static async getUserComplaints(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '10');
      const status = c.req.query('status');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const complaintsCollection = db.collection('complaints');

      const query: any = { userId: user.id };
      if (status) {
        query.status = status;
      }

      const [complaints, total] = await Promise.all([
        complaintsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        complaintsCollection.countDocuments(query),
      ]);

      logger.info({ userId: user.id, count: complaints.length }, 'Fetched user complaints');

      return ResponseHelper.paginated(c, complaints, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching user complaints');
      return ResponseHelper.serverError(c, 'Failed to fetch complaints');
    }
  }

  // Get all complaints (Admin only)
  static async getAllComplaints(c: Context) {
    try {
      const page = parseInt(c.req.query('page') || '1');
      const limit = parseInt(c.req.query('limit') || '20');
      const status = c.req.query('status');
      const skip = (page - 1) * limit;

      const db = await getDB();
      const complaintsCollection = db.collection('complaints');
      const usersCollection = db.collection('user');

      const query: any = {};
      if (status) {
        query.status = status;
      }

      const [complaints, total] = await Promise.all([
        complaintsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray(),
        complaintsCollection.countDocuments(query),
      ]);

      // Populate user details
      for (const complaint of complaints) {
        const user = await usersCollection.findOne({ id: complaint.userId });
        complaint.user = user
          ? {
              id: user.id,
              name: user.name,
              email: user.email,
              phone: user.phone,
            }
          : null;
      }

      logger.info({ count: complaints.length, page, limit }, 'Fetched all complaints');

      return ResponseHelper.paginated(c, complaints, {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      });
    } catch (error) {
      logger.error({ error }, 'Error fetching all complaints');
      return ResponseHelper.serverError(c, 'Failed to fetch complaints');
    }
  }

  // Respond to complaint (Admin only)
  static async respondToComplaint(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const complaintId = c.req.param('id');
      const body = await c.req.json();
      const { response, status } = body;

      const validationError = ResponseHelper.validateRequired({ response }, ['response']);
      if (validationError) {
        return ResponseHelper.badRequest(c, validationError);
      }

      // Validate status if provided
      const validStatuses = ['pending', 'in-progress', 'resolved', 'closed'];
      if (status && !validStatuses.includes(status)) {
        return ResponseHelper.badRequest(c, `Status must be one of: ${validStatuses.join(', ')}`);
      }

      const db = await getDB();
      const complaintsCollection = db.collection('complaints');
      const usersCollection = db.collection('user');

      // Get complaint
      const complaint = await complaintsCollection.findOne({ id: complaintId });

      if (!complaint) {
        return ResponseHelper.notFound(c, 'Complaint not found');
      }

      // Update complaint
      await complaintsCollection.updateOne(
        { id: complaintId },
        {
          $set: {
            response,
            status: status || 'resolved',
            respondedBy: user.id,
            respondedAt: new Date(),
            updatedAt: new Date(),
          },
        }
      );

      // Get customer details
      const customer = await usersCollection.findOne({ id: complaint.userId });

      if (customer && customer.email) {
        // Send email to customer
        const emailHtml = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #333;">Response to Your Complaint</h2>
            <p>Hello ${customer.name},</p>
            <p>We have responded to your complaint:</p>
            
            <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #555;">Your Complaint:</h3>
              <p><strong>Subject:</strong> ${complaint.subject}</p>
              <p><strong>Description:</strong> ${complaint.description}</p>
            </div>
            
            <div style="background-color: #e8f5e9; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #2e7d32;">Our Response:</h3>
              <p>${response}</p>
            </div>
            
            <p>Status: <strong>${status || 'resolved'}</strong></p>
            
            <p>If you have any further questions, please don't hesitate to contact us.</p>
            
            <p>Best regards,<br>SortedNow Support Team</p>
          </div>
        `;

        await sendEmail({
          to: customer.email,
          subject: `Response to Your Complaint: ${complaint.subject}`,
          html: emailHtml,
        });

        logger.info({ complaintId, customerEmail: customer.email }, 'Complaint response email sent');
      }

      const updatedComplaint = await complaintsCollection.findOne({ id: complaintId });

      logger.info({ complaintId, respondedBy: user.id }, 'Complaint responded to');

      return ResponseHelper.ok(
        c,
        { complaint: updatedComplaint },
        'Response sent successfully and customer notified via email'
      );
    } catch (error) {
      logger.error({ error }, 'Error responding to complaint');
      return ResponseHelper.serverError(c, 'Failed to respond to complaint');
    }
  }

  // Get complaint by ID
  static async getComplaintById(c: Context) {
    try {
      const user = c.get('user');

      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const complaintId = c.req.param('id');

      const db = await getDB();
      const complaintsCollection = db.collection('complaints');
      const usersCollection = db.collection('user');

      const complaint = await complaintsCollection.findOne({ id: complaintId });

      if (!complaint) {
        return ResponseHelper.notFound(c, 'Complaint not found');
      }

      // Check access: user must be the complaint owner or admin
      if (complaint.userId !== user.id && user.role !== 'admin') {
        return ResponseHelper.forbidden(c, 'You do not have access to this complaint');
      }

      // Populate user details
      const customer = await usersCollection.findOne({ id: complaint.userId });
      complaint.user = customer
        ? {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
          }
        : null;

      logger.info({ complaintId, userId: user.id }, 'Fetched complaint by ID');

      return ResponseHelper.ok(c, { complaint });
    } catch (error) {
      logger.error({ error }, 'Error fetching complaint');
      return ResponseHelper.serverError(c, 'Failed to fetch complaint');
    }
  }
}
