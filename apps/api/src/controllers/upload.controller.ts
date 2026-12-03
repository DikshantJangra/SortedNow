import { Context } from 'hono';
import { logger } from '../lib/logger.js';
import { ResponseHelper } from '../lib/response.js';
import { isOwnUpload } from '../lib/security.js';
import * as path from 'path';
import * as fs from 'fs/promises';

// Extension comes from the validated type, never from the client's file name
const extensions: Record<string, string> = {
  'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp',
  'application/pdf': '.pdf', 'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
};

export class UploadController {
  // Upload single or multiple files (authenticated users)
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

      // Parse multipart form data
      const body = await c.req.parseBody({ all: true });

      // Get file(s) from body
      const files = multiple ? body['files'] : body['file'];

      if (!files) {
        return ResponseHelper.badRequest(c, 'No file uploaded');
      }

      // Ensure uploads directory exists
      const uploadsDir = path.join(process.cwd(), 'uploads');
      try {
        await fs.mkdir(uploadsDir, { recursive: true });
      } catch (error: any) {
        // Directory might already exist or permission issue
        if (error.code !== 'EEXIST') {
          logger.error({ error, uploadsDir }, 'Failed to create uploads directory');
          // Try to continue anyway - directory might exist
        }
      }

      // Define allowed MIME types
      const allowedTypes: Record<string, string[]> = {
        image: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
        document: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        any: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      };

      const maxFileSizes: Record<string, number> = {
        image: 20 * 1024 * 1024, // 20MB for images
        document: 50 * 1024 * 1024, // 50MB for documents
        any: 50 * 1024 * 1024, // 50MB for any
      };

      const allowed = allowedTypes[uploadType] || allowedTypes.image;
      const maxSize = maxFileSizes[uploadType];

      if (multiple && Array.isArray(files)) {
        // Handle multiple files
        if (files.length === 0) {
          return ResponseHelper.badRequest(c, 'No files uploaded');
        }

        if (files.length > maxFiles) {
          return ResponseHelper.badRequest(c, `Maximum ${maxFiles} files allowed`);
        }

        const uploadedFiles = [];

        for (const file of files) {
          if (!(file instanceof File)) {
            continue;
          }

          // Validate file type
          if (!allowed.includes(file.type)) {
            return ResponseHelper.badRequest(c, `File type '${file.type}' is not allowed for upload type '${uploadType}'. Allowed types: ${allowed.join(', ')}`);
          }

          // Validate file size
          if (file.size > maxSize) {
            return ResponseHelper.badRequest(c, `File size exceeds ${maxSize / 1024 / 1024}MB limit`);
          }

          // Generate unique filename
          const timestamp = Date.now();
          const randomString = Math.random().toString(36).substring(7);
          const extension = extensions[file.type];
          const filename = `${user.id}_${timestamp}_${randomString}${extension}`;
          const filepath = path.join(uploadsDir, filename);

          // Save file
          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          await fs.writeFile(filepath, buffer);

          uploadedFiles.push({
            url: `/uploads/${filename}`,
            filename: filename,
            originalName: file.name,
            size: file.size,
            mimeType: file.type,
          });
        }

        logger.info({
          userId: user.id,
          count: uploadedFiles.length,
          type: uploadType
        }, 'Multiple files uploaded successfully');

        return ResponseHelper.created(c, {
          files: uploadedFiles,
          count: uploadedFiles.length,
          uploadType: uploadType,
        }, `${uploadedFiles.length} file(s) uploaded successfully`);
      } else {
        // Handle single file
        const file = Array.isArray(files) ? files[0] : files;

        if (!(file instanceof File)) {
          return ResponseHelper.badRequest(c, 'No file uploaded');
        }

        // Validate file type
        if (!allowed.includes(file.type)) {
          return ResponseHelper.badRequest(c, `File type '${file.type}' is not allowed for upload type '${uploadType}'. Allowed types: ${allowed.join(', ')}`);
        }

        // Validate file size
        if (file.size > maxSize) {
          return ResponseHelper.badRequest(c, `File size exceeds ${maxSize / 1024 / 1024}MB limit`);
        }

        // Generate unique filename
        const timestamp = Date.now();
        const randomString = Math.random().toString(36).substring(7);
        const extension = extensions[file.type];
        const filename = `${user.id}_${timestamp}_${randomString}${extension}`;
        const filepath = path.join(uploadsDir, filename);

        // Save file
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        await fs.writeFile(filepath, buffer);

        const fileUrl = `/uploads/${filename}`;

        logger.info({
          userId: user.id,
          filename: filename,
          size: file.size,
          type: uploadType
        }, 'File uploaded successfully');

        return ResponseHelper.created(c, {
          file: {
            url: fileUrl,
            filename: filename,
            originalName: file.name,
            size: file.size,
            mimeType: file.type,
            uploadType: uploadType,
          }
        }, 'File uploaded successfully');
      }
    } catch (error: any) {
      logger.error({ error }, 'Error uploading file(s)');
      return ResponseHelper.serverError(c, error.message || 'Failed to upload file(s)');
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
        if (!isOwnUpload(fname, user.id)) {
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
        image: 20 * 1024 * 1024, // 20MB for images
        document: 50 * 1024 * 1024, // 50MB for documents
        any: 50 * 1024 * 1024, // 50MB for any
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
