/**
 * Upload Controller
 * Handles file uploads to AWS S3
 */
const asyncHandler = require('../../../middleware/async');
const { delete_file, delete_files, extract_key_from_url } = require('../../../config/s3');
const mongoose = require('mongoose');

/**
 * @desc    Upload single file to S3
 * @route   POST /api/v1/upload/:entity_type
 * @access  Private
 */
exports.upload_file = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No file uploaded'
    });
  }

  const file_data = req.uploaded_files[0];

  res.status(200).json({
    success: true,
    data: {
      key: file_data.key,
      url: file_data.url,
      original_name: file_data.original_name,
      mime_type: file_data.mime_type,
      size: file_data.size
    }
  });
});

/**
 * @desc    Upload multiple files to S3
 * @route   POST /api/v1/upload/multiple/:entity_type
 * @access  Private
 */
exports.upload_multiple_files = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'No files uploaded'
    });
  }

  const files_data = req.uploaded_files.map(file => ({
    key: file.key,
    url: file.url,
    original_name: file.original_name,
    mime_type: file.mime_type,
    size: file.size
  }));

  res.status(200).json({
    success: true,
    count: files_data.length,
    data: files_data
  });
});

/**
 * @desc    Delete file from S3 by key or URL
 * @route   DELETE /api/v1/upload/:key
 * @access  Private
 */
exports.delete_file = asyncHandler(async (req, res) => {
  const { key } = req.params;

  if (!key) {
    return res.status(400).json({
      success: false,
      message: 'File key or URL is required'
    });
  }

  // Decode the key if it's URL encoded
  const decoded_key = decodeURIComponent(key);
  
  // Extract key from URL if a URL was provided
  const s3_key = extract_key_from_url(decoded_key);

  await delete_file(s3_key);

  res.status(200).json({
    success: true,
    message: 'File deleted successfully'
  });
});

/**
 * @desc    Delete multiple files from S3 by keys or URLs
 * @route   DELETE /api/v1/upload/multiple
 * @access  Private
 */
exports.delete_multiple_files = asyncHandler(async (req, res) => {
  const { urls } = req.body;

  if (!urls || !Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Array of file URLs is required'
    });
  }

  // Extract keys from URLs
  const keys = urls.map(url => extract_key_from_url(decodeURIComponent(url)));

  await delete_files(keys);

  res.status(200).json({
    success: true,
    message: 'Files deleted successfully'
  });
});
