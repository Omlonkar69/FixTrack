const multer = require('multer');
const { ZodError } = require('zod');
const ApiError = require('../utils/apiError');

const errorHandler = (err, _req, res, _next) => {
  let statusCode = 500;
  let message = 'Internal server error.';
  let errors;

  if (err instanceof ZodError || err.name === 'ZodError') {
    statusCode = 400;
    message = 'Validation failed.';
    const issues = Array.isArray(err.issues) ? err.issues : [];
    errors = issues.map((issue) => ({
      field: Array.isArray(issue.path) ? issue.path.join('.') : '',
      message: issue.message,
    }));
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'Device photo must be 5MB or smaller.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = `Unexpected file upload field: ${err.field || 'unknown'}.`;
    } else {
      message = err.message || 'File upload failed.';
    }
  } else if (err.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    message = 'Validation failed.';
    errors = Object.values(err.errors).map((item) => ({
      field: item.path || '',
      message: item.message,
    }));
  } else if (err.code === 11000) {
    statusCode = 409;
    const fields = err.keyPattern ? Object.keys(err.keyPattern) : [];
    const fieldLabel = fields.length ? fields.join(', ') : 'field';
    message = `Duplicate value for ${fieldLabel}.`;
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path || 'identifier'} format.`;
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token.';
  } else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired.';
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload.';
  } else if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else {
    console.error('Unhandled error:', err);
  }

  const body = { success: false, message };
  if (errors && errors.length > 0) {
    body.errors = errors;
  }

  return res.status(statusCode).json(body);
};

module.exports = errorHandler;
