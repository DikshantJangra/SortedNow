export const uploadPaths = {
  '/api/upload/config': {
    get: {
      summary: 'Get Uppy configuration',
      description: 'Get Uppy client configuration for file uploads. Specify type to get appropriate restrictions.',
      tags: ['File Upload'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'type',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['image', 'document', 'any'],
            default: 'image'
          },
          description: 'Upload type: image (5MB, images only), document (10MB, PDF/DOC), any (10MB, all types)',
        },
        {
          name: 'multiple',
          in: 'query',
          schema: {
            type: 'boolean',
            default: false
          },
          description: 'Allow multiple file uploads',
        },
        {
          name: 'maxFiles',
          in: 'query',
          schema: {
            type: 'integer',
            default: 5
          },
          description: 'Maximum number of files (only applies when multiple=true)',
        },
      ],
      responses: {
        '200': {
          description: 'Uppy configuration',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: 'Uppy configuration' },
                  data: {
                    type: 'object',
                    properties: {
                      config: {
                        type: 'object',
                        properties: {
                          endpoint: { type: 'string', example: '/api/upload?type=image' },
                          method: { type: 'string', example: 'POST' },
                          formData: { type: 'boolean', example: true },
                          fieldName: { type: 'string', example: 'file' },
                          uploadType: { type: 'string', example: 'image' },
                          restrictions: {
                            type: 'object',
                            properties: {
                              maxFileSize: { type: 'number', example: 5242880 },
                              maxNumberOfFiles: { type: 'number', example: 1 },
                              allowedFileTypes: {
                                type: 'array',
                                items: { type: 'string' },
                                example: ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid type parameter',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Invalid type. Must be one of: image, document, any' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
  },
  '/api/upload': {
    post: {
      summary: 'Upload file(s)',
      description: 'Upload single or multiple files. Use with Uppy for better UX. Max size: 10MB per file.',
      tags: ['File Upload'],
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: 'type',
          in: 'query',
          schema: {
            type: 'string',
            enum: ['image', 'document', 'any'],
            default: 'image'
          },
          description: 'Upload type',
        },
        {
          name: 'multiple',
          in: 'query',
          schema: {
            type: 'boolean',
            default: false
          },
          description: 'Allow multiple file uploads',
        },
        {
          name: 'maxFiles',
          in: 'query',
          schema: {
            type: 'integer',
            default: 5
          },
          description: 'Maximum number of files (when multiple=true)',
        },
      ],
      requestBody: {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                file: {
                  type: 'string',
                  format: 'binary',
                  description: 'Single file (when multiple=false)',
                },
                files: {
                  type: 'array',
                  items: {
                    type: 'string',
                    format: 'binary',
                  },
                  description: 'Multiple files (when multiple=true)',
                },
              },
            },
          },
        },
      },
      responses: {
        '201': {
          description: 'File(s) uploaded successfully',
          content: {
            'application/json': {
              schema: {
                oneOf: [
                  {
                    type: 'object',
                    description: 'Single file response',
                    properties: {
                      success: { type: 'boolean', example: true },
                      message: { type: 'string', example: 'File uploaded successfully' },
                      data: {
                        type: 'object',
                        properties: {
                          file: {
                            type: 'object',
                            properties: {
                              url: { type: 'string', example: '/uploads/user123_1234567890_abc123.jpg' },
                              filename: { type: 'string', example: 'user123_1234567890_abc123.jpg' },
                              originalName: { type: 'string', example: 'profile.jpg' },
                              size: { type: 'number', example: 102400 },
                              mimeType: { type: 'string', example: 'image/jpeg' },
                              uploadType: { type: 'string', example: 'image' },
                            },
                          },
                        },
                      },
                    },
                  },
                  {
                    type: 'object',
                    description: 'Multiple files response',
                    properties: {
                      success: { type: 'boolean', example: true },
                      message: { type: 'string', example: '3 file(s) uploaded successfully' },
                      data: {
                        type: 'object',
                        properties: {
                          files: {
                            type: 'array',
                            items: {
                              type: 'object',
                              properties: {
                                url: { type: 'string' },
                                filename: { type: 'string' },
                                originalName: { type: 'string' },
                                size: { type: 'number' },
                                mimeType: { type: 'string' },
                              },
                            },
                          },
                          count: { type: 'number', example: 3 },
                          uploadType: { type: 'string', example: 'image' },
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        },
        '400': {
          description: 'Invalid file or file too large',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: {
                    type: 'string',
                    oneOf: [
                      { example: 'No file uploaded' },
                      { example: 'File size exceeds 5MB limit' },
                      { example: 'Only image files are allowed (JPEG, PNG, GIF, WebP)' }
                    ]
                  },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
    delete: {
      summary: 'Delete uploaded file(s)',
      description: 'Delete one or more previously uploaded files. Users can only delete their own files.',
      tags: ['File Upload'],
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                filename: {
                  type: 'string',
                  description: 'Single filename to delete',
                  example: 'user123_1234567890_abc123.jpg'
                },
                filenames: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Array of filenames to delete',
                  example: ['user123_1234567890_abc123.jpg', 'user123_1234567891_def456.jpg']
                },
              },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'File(s) deleted successfully',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: true },
                  message: { type: 'string', example: '2 file(s) deleted successfully' },
                  data: {
                    type: 'object',
                    properties: {
                      deleted: {
                        type: 'array',
                        items: { type: 'string' },
                        example: ['user123_1234567890_abc123.jpg', 'user123_1234567891_def456.jpg']
                      },
                      failed: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            filename: { type: 'string' },
                            reason: { type: 'string' },
                          },
                        },
                        example: []
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '400': {
          description: 'Invalid input',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Filename is required' },
                },
              },
            },
          },
        },
        '403': {
          description: 'Forbidden - Can only delete own files',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'You can only delete your own files' },
                },
              },
            },
          },
        },
        '404': {
          description: 'File not found',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'File not found' },
                },
              },
            },
          },
        },
        '401': {
          description: 'Unauthorized',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  success: { type: 'boolean', example: false },
                  error: { type: 'string', example: 'Unauthorized - Please sign in' },
                },
              },
            },
          },
        },
      },
    },
  },
};
