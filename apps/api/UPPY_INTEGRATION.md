# Uppy File Upload Integration Guide

## Overview

This API uses [Uppy](https://uppy.io/) for handling file uploads. Uppy provides a sleek, modular file uploader that works seamlessly with our backend.

## Backend Setup

The backend is configured with:
- **Multer** for handling multipart/form-data
- **Max file size**: 5MB
- **Allowed types**: Images only (JPEG, PNG, GIF, WebP)
- **Storage**: Local filesystem (`/uploads` directory)
- **Security**: User-specific filenames, authentication required

## Frontend Integration

### 1. Install Uppy (Client-side)

```bash
npm install @uppy/core @uppy/dashboard @uppy/xhr-upload
```

### 2. Basic React/Vue/HTML Example

```javascript
import Uppy from '@uppy/core';
import Dashboard from '@uppy/dashboard';
import XHRUpload from '@uppy/xhr-upload';

import '@uppy/core/dist/style.css';
import '@uppy/dashboard/dist/style.css';

// Get Uppy configuration from API
const response = await fetch('/api/upload/config', {
  headers: {
    'Authorization': `Bearer ${yourAuthToken}`
  }
});
const { data } = await response.json();
const config = data.config;

// Initialize Uppy
const uppy = new Uppy({
  restrictions: config.restrictions,
  autoProceed: false,
})
  .use(Dashboard, {
    inline: true,
    target: '#uppy-dashboard',
    proudlyDisplayPoweredByUppy: false,
  })
  .use(XHRUpload, {
    endpoint: config.endpoint,
    method: config.method,
    formData: config.formData,
    fieldName: config.fieldName,
    headers: {
      'Authorization': `Bearer ${yourAuthToken}`
    },
  });

// Handle upload success
uppy.on('upload-success', (file, response) => {
  const fileData = response.body.data.file;
  console.log('File uploaded:', fileData);
  
  // Update user profile with image URL
  updateProfile({ image: fileData.url });
});

// Handle upload error
uppy.on('upload-error', (file, error) => {
  console.error('Upload error:', error);
});
```

### 3. Simple HTML Example

```html
<!DOCTYPE html>
<html>
<head>
  <link href="https://releases.transloadit.com/uppy/v3.21.0/uppy.min.css" rel="stylesheet">
</head>
<body>
  <div id="uppy-dashboard"></div>

  <script type="module">
    import { Uppy, Dashboard, XHRUpload } from "https://releases.transloadit.com/uppy/v3.21.0/uppy.min.mjs"

    const uppy = new Uppy({
      restrictions: {
        maxFileSize: 5 * 1024 * 1024,
        maxNumberOfFiles: 1,
        allowedFileTypes: ['image/*']
      }
    })
    .use(Dashboard, {
      inline: true,
      target: '#uppy-dashboard'
    })
    .use(XHRUpload, {
      endpoint: 'http://localhost:3000/api/upload',
      formData: true,
      fieldName: 'file',
      headers: {
        'Authorization': 'Bearer YOUR_TOKEN_HERE'
      }
    })

    uppy.on('upload-success', (file, response) => {
      console.log('Upload successful!', response.body.data.file)
    })
  </script>
</body>
</html>
```

## API Endpoints

### 1. Get Uppy Configuration
```
GET /api/upload/config
Authorization: Bearer {token}
```

Response:
```json
{
  "success": true,
  "data": {
    "config": {
      "endpoint": "/api/upload",
      "method": "POST",
      "formData": true,
      "fieldName": "file",
      "restrictions": {
        "maxFileSize": 5242880,
        "maxNumberOfFiles": 1,
        "allowedFileTypes": ["image/jpeg", "image/png", "image/gif", "image/webp"]
      }
    }
  }
}
```

### 2. Upload File
```
POST /api/upload
Authorization: Bearer {token}
Content-Type: multipart/form-data

file: [binary data]
```

Response:
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "file": {
      "url": "/uploads/user123_1234567890_abc123.jpg",
      "filename": "user123_1234567890_abc123.jpg",
      "originalName": "profile.jpg",
      "size": 102400,
      "type": "image/jpeg"
    }
  }
}
```

### 3. Delete File
```
DELETE /api/upload
Authorization: Bearer {token}
Content-Type: application/json

{
  "filename": "user123_1234567890_abc123.jpg"
}
```

## Usage Flow

1. **Get Configuration**: Fetch Uppy config from `/api/upload/config`
2. **Initialize Uppy**: Set up Uppy with the configuration
3. **Upload File**: User selects and uploads file via Uppy dashboard
4. **Get File URL**: On success, receive file URL from response
5. **Update Profile**: Use the file URL to update user profile image

## Example: Update Profile with Image

```javascript
// After successful upload
uppy.on('upload-success', async (file, response) => {
  const imageUrl = response.body.data.file.url;
  
  // Update user profile
  const profileResponse = await fetch('/api/user/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${yourAuthToken}`
    },
    body: JSON.stringify({
      name: 'John Doe',
      phone: '+1234567890',
      address: '123 Main St',
      image: imageUrl  // Add the uploaded image URL
    })
  });
  
  const result = await profileResponse.json();
  console.log('Profile updated:', result);
});
```

## Security Notes

- All upload endpoints require authentication
- Users can only delete their own files
- File size is limited to 5MB
- Only image files are allowed
- Filenames are prefixed with user ID for security

## Troubleshooting

### CORS Issues
Make sure your frontend origin is allowed in the CORS configuration.

### Authentication Errors
Ensure the Authorization header is properly set with a valid JWT token.

### File Size Errors
Check that files are under 5MB before uploading.

### File Type Errors
Only JPEG, PNG, GIF, and WebP images are supported.
