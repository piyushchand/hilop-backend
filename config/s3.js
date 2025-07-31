/**
 * AWS S3 Configuration
 * Configures AWS SDK v3 for S3 operations
 */
const { S3Client, DeleteObjectCommand, DeleteObjectsCommand } = require('@aws-sdk/client-s3');
const multer = require('multer');
const multerS3 = require('multer-s3');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

// Load environment variables
const s3_config = {
  region: process.env.AWS_REGION || 'ap-south-1',
  bucket: process.env.AWS_S3_BUCKET_NAME || 'hilop-s3-bucket'
};
console.log(process.env.AWS_S3_BUCKET_NAME, 'process.env');
// Create S3 client
const s3_client = new S3Client({
  region: s3_config.region,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

// File type validation
const file_filter = (req, file, cb) => {
  // Allowed file types
  const allowed_mime_types = {
    'image': ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    'video': ['video/mp4', 'video/mpeg', 'video/quicktime']
  };
  
  // Check if file type is allowed
  if ([...allowed_mime_types.image, ...allowed_mime_types.video].includes(file.mimetype)) {
    cb(null, true);
  } else {
    return cb(new Error('Invalid file type. Only JPEG, PNG, GIF, WEBP, MP4, MPEG, and QuickTime files are allowed.'), false);
  }
};

// Get folder name based on entity type
const get_folder_name = (entity_type) => {
  if (entity_type === 'user') return 'user';
  if (entity_type === 'product') return 'product';
  if (entity_type === 'diet') return 'diet';
  if (entity_type === 'brand') return 'brand';
  return 'misc';
};

// Configure multer for S3 upload
const upload_config = multer({
  storage: multerS3({
    s3: s3_client,
    bucket: s3_config.bucket,
    metadata: function (req, file, cb) {
      cb(null, { fieldName: file.fieldname });
    },
    key: function (req, file, cb) {
      const folder = get_folder_name(req.params.entity_type);
      const file_name = `${uuidv4()}${path.extname(file.originalname)}`;
      const key = `${folder}/${file_name}`;
      
      // Store the key in the request for later use
      if (!req.uploaded_files) {
        req.uploaded_files = [];
      }
      
      req.uploaded_files.push({
        key: key,
        original_name: file.originalname,
        mime_type: file.mimetype,
        size: file.size,
        url: `https://${s3_config.bucket}.s3.${s3_config.region}.amazonaws.com/${key}`
      });
      
      cb(null, key);
    }
  }),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: file_filter
});

// Create upload middleware for single file
const upload_single = (field_name = 'file') => upload_config.single(field_name);

// Create upload middleware for multiple files
const upload_multiple = (field_name = 'files', max_count = 10) => upload_config.array(field_name, max_count);

// Delete file from S3
const delete_file = async (key) => {
  const params = {
    Bucket: s3_config.bucket,
    Key: key
  };
  
  try {
    const command = new DeleteObjectCommand(params);
    return await s3_client.send(command);
  } catch (error) {
    console.error('Error deleting file from S3:', error);
    throw error;
  }
};

// Delete multiple files from S3
const delete_files = async (keys) => {
  if (!keys || keys.length === 0) {
    return Promise.resolve();
  }
  
  const params = {
    Bucket: s3_config.bucket,
    Delete: {
      Objects: keys.map(key => ({ Key: key })),
      Quiet: false
    }
  };
  
  try {
    const command = new DeleteObjectsCommand(params);
    return await s3_client.send(command);
  } catch (error) {
    console.error('Error deleting multiple files from S3:', error);
    throw error;
  }
};

// Extract S3 key from URL
const extract_key_from_url = (url) => {
  try {
    const parsed_url = new URL(url);
    // Remove the leading slash if present
    const pathname = parsed_url.pathname.startsWith('/') ? parsed_url.pathname.substring(1) : parsed_url.pathname;
    return pathname;
  } catch (error) {
    // If URL parsing fails, assume the input is already a key
    return url;
  }
};

module.exports = {
  s3_client,
  upload_single,
  upload_multiple,
  delete_file,
  delete_files,
  extract_key_from_url,
  s3_config
};
