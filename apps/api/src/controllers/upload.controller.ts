import { Context } from 'hono';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import multer from 'multer';
import * as path from 'path';
import * as fs from 'fs/promises';
import type { Request } from 'express';

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req: Request, file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
    const uploadsDir = path.join(process.cwd(), 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });
    cb(null, uploadsDir);
  },
  filename: (req: any, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
    const userId = req.userId || 'anonymous';
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(7);
    const extension = path.extname(file.originalname);
    const filename = `${userId}_${timestamp}_${randomString}${extension}`;
    cb(null, filename);
  },
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit (increased for documents)
  },
  fileFilter: (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const uploadType = req.uploadType || 'image';
    
    const allowedTypes: Record<string, string[]> = {
      image: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
      document: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      any: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    };
    
    const allowed = allowedTypes[uploadType] || allowedTypes.image;
    
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Only ${uploadType} files are allowed`));
    }
  },
});

export class UploadController {
  // Upload single or multiple files using Uppy (authenticated users)
  static async uploadFile(c: Context): Promise<Response> {
    try {
      const user = c.get('user');
      
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      // Get upload type from query parameter (default: image)
      const uploadType = c.req.query('type') || 'image';
      const multiple = c.req.query('multiple') === 'true';
      const maxFiles = parseInt(c.req.query('maxFiles') || '5');
      
      const validTypes = ['image', 'document', 'any'];
      
      if (!validTypes.includes(uploadType)) {
        return ResponseHelper.badRequest(c, `Invalid type. Must be one of: ${validTypes.join(', ')}`);
      }

      // Get the raw request for multer
      const req: any = c.req.raw;
      req.userId = user.id;
      req.uploadType = uploadType;

      return new Promise((resolve) => {
        const uploadMiddleware = multiple 
          ? upload.array('files', maxFiles) 
          : upload.single('file');
        
        uploadMiddleware(req, {} as any, (err: any) => {
          if (err) {
            logger.error({ error: err }, 'Error uploading file(s)');
            if (err.message && err.message.includes('File too large')) {
              resolve(ResponseHelper.badRequest(c, 'File size exceeds 10MB limit'));
            } else if (err.message && err.message.includes('Only')) {
              resolve(ResponseHelper.badRequest(c, err.message));
            } else if (err.message && err.message.includes('Too many files')) {
              resolve(ResponseHelper.badRequest(c, `Maximum ${maxFiles} files allowed`));
            } else {
              resolve(ResponseHelper.serverError(c, 'Failed to upload file(s)'));
            }
            return;
          }

          if (multiple) {
            // Handle multiple files
            const files = req.files;
            if (!files || files.length === 0) {
              resolve(ResponseHelper.badRequest(c, 'No files uploaded'));
              return;
            }

            const uploadedFiles = files.map((file: any) => ({
              url: `/uploads/${file.filename}`,
              filename: file.filename,
              originalName: file.originalname,
              size: file.size,
              mimeType: file.mimetype,
            }));

            logger.info({ 
              userId: user.id, 
              count: files.length,
              type: uploadType 
            }, 'Multiple files uploaded successfully via Uppy');

            resolve(ResponseHelper.created(c, {
              files: uploadedFiles,
              count: files.length,
              uploadType: uploadType,
            }, `${files.length} file(s) uploaded successfully`));
          } else {
            // Handle single file
            const file = req.file;
            if (!file) {
              resolve(ResponseHelper.badRequest(c, 'No file uploaded'));
              return;
            }

            const fileUrl = `/uploads/${file.filename}`;

            logger.info({ 
              userId: user.id, 
              filename: file.filename, 
              size: file.size, 
              type: uploadType 
            }, 'File uploaded successfully via Uppy');

            resolve(ResponseHelper.created(c, {
              file: {
                url: fileUrl,
                filename: file.filename,
                originalName: file.originalname,
                size: file.size,
                mimeType: file.mimetype,
                uploadType: uploadType,
              }
            }, 'File uploaded successfully'));
          }
        });
      });
    } catch (error: any) {
      logger.error({ error }, 'Error uploading file(s)');
      return ResponseHelper.serverError(c, 'Failed to upload file(s)');
    }
  }

  // Delete file (authenticated users - only their own files)
  static async deleteFile(c: Context) {
    try {
      const user = c.get('user');
      
      if (!user) {
        return ResponseHelper.unauthorized(c);
      }

      const body = await c.req.json();
      const { filename, filenames } = body;

      // Support both single and multiple file deletion
      const filesToDelete = filenames || (filename ? [filename] : []);

      if (filesToDelete.length === 0) {
        return ResponseHelper.badRequest(c, 'Filename or filenames array is required');
      }

      const results = {
        deleted: [] as string[],
        failed: [] as { filename: string; reason: string }[],
      };

      for (const fname of filesToDelete) {
        // Security check: ensure filename belongs to the user
        if (!fname.startsWith(user.id)) {
          results.failed.push({ filename: fname, reason: 'You can only delete your own files' });
          continue;
        }

        const filepath = path.join(process.cwd(), 'uploads', fname);

        // Check if file exists
        try {
          await fs.access(filepath);
          await fs.unlink(filepath);
          results.deleted.push(fname);
        } catch {
          results.failed.push({ filename: fname, reason: 'File not found' });
        }
      }

      logger.info({ 
        userId: user.id, 
        deleted: results.deleted.length,
        failed: results.failed.length 
      }, 'File deletion completed');

      if (results.deleted.length === 0) {
        return ResponseHelper.badRequest(c, 'No files were deleted');
      }

      return ResponseHelper.ok(c, results, `${results.deleted.length} file(s) deleted successfully`);
    } catch (error: any) {
      logger.error({ error }, 'Error deleting file(s)');
      return ResponseHelper.serverError(c, 'Failed to delete file(s)');
    }
  }

  // Get Uppy configuration (for client-side)
  static async getUppyConfig(c: Context) {
    try {

      const uploadType = c.req.query('type') || 'image';
      const multiple = c.req.query('multiple') === 'true';
      const maxFiles = parseInt(c.req.query('maxFiles') || '5');
      
      const validTypes = ['image', 'document', 'any'];
      
      if (!validTypes.includes(uploadType)) {
        return ResponseHelper.badRequest(c, `Invalid type. Must be one of: ${validTypes.join(', ')}`);
      }

      const allowedFileTypes: Record<string, string[]> = {
        image: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
        document: ['application/pdf', '.doc', '.docx'],
        any: ['image/*', 'application/pdf', '.doc', '.docx'],
      };

      const maxFileSizes: Record<string, number> = {
        image: 5 * 1024 * 1024, // 5MB for images
        document: 10 * 1024 * 1024, // 10MB for documents
        any: 10 * 1024 * 1024, // 10MB for any
      };

      const config = {
        endpoint: `/api/upload?type=${uploadType}&multiple=${multiple}&maxFiles=${maxFiles}`,
        method: 'POST',
        formData: true,
        fieldName: multiple ? 'files' : 'file',
        uploadType: uploadType,
        multiple: multiple,
        headers: {
          // Client should add Authorization header
        },
        restrictions: {
          maxFileSize: maxFileSizes[uploadType],
          maxNumberOfFiles: multiple ? maxFiles : 1,
          allowedFileTypes: allowedFileTypes[uploadType],
        },
      };

      return ResponseHelper.ok(c, { config }, 'Uppy configuration');
    } catch (error: any) {
      logger.error({ error }, 'Error getting Uppy config');
      return ResponseHelper.serverError(c, 'Failed to get Uppy configuration');
    }
  }
}
