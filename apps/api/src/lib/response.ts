import { Context } from 'hono';

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class ResponseHelper {
  // Success responses
  static success<T>(c: Context, data?: T, message?: string, statusCode: number = 200): Response {
    const response: ApiResponse<T> = {
      success: true,
      ...(message && { message }),
      ...(data && { data }),
    };
    return c.json(response, statusCode as any);
  }

  static created<T>(c: Context, data?: T, message: string = 'Created successfully'): Response {
    return this.success(c, data, message, 201);
  }

  static ok<T>(c: Context, data?: T, message?: string): Response {
    return this.success(c, data, message, 200);
  }

  // Success with pagination
  static paginated<T>(
    c: Context,
    data: T[],
    pagination: { page: number; limit: number; total: number; totalPages: number },
    message?: string
  ): Response {
    const response: ApiResponse<T[]> = {
      success: true,
      ...(message && { message }),
      data,
      pagination,
    };
    return c.json(response, 200);
  }

  // Error responses
  static error(c: Context, error: string, statusCode: number = 500): Response {
    const response: ApiResponse = {
      success: false,
      error,
    };
    return c.json(response, statusCode as any);
  }

  static badRequest(c: Context, error: string = 'Bad request'): Response {
    return this.error(c, error, 400);
  }

  static unauthorized(c: Context, error: string = 'Unauthorized - Please sign in'): Response {
    return this.error(c, error, 401);
  }

  static forbidden(c: Context, error: string = 'Forbidden - Admin access required'): Response {
    return this.error(c, error, 403);
  }

  static notFound(c: Context, error: string = 'Not found'): Response {
    return this.error(c, error, 404);
  }

  static conflict(c: Context, error: string = 'Conflict'): Response {
    return this.error(c, error, 409);
  }

  static serverError(c: Context, error: string = 'Internal server error'): Response {
    return this.error(c, error, 500);
  }

  // Validation helper
  static validateRequired(fields: Record<string, any>, requiredFields: string[]): string | null {
    const missing = requiredFields.filter(field => !fields[field]);
    if (missing.length > 0) {
      return `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`;
    }
    return null;
  }
}