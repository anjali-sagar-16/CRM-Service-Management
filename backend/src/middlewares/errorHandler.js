import AppError from '../utils/AppError.js';

/**
 * Global Express centralized error handling middleware
 * Safely normalizes operational errors, PostgreSQL errors, and unexpected server failures.
 */
const errorHandler = (err, req, res, next) => {
  let error = err;

  // If error is not already an AppError instance, map known database errors
  if (!(error instanceof AppError)) {
    // PostgreSQL error 23505: Unique constraint violation (e.g. duplicate email)
    if (err.code === '23505') {
      const detail = err.detail || '';
      const match = detail.match(/Key \((.*?)\)=\((.*?)\)/);
      const message = match
        ? `Duplicate value error: ${match[1]} with value '${match[2]}' already exists.`
        : 'A record with this unique identifier already exists.';
      error = new AppError(message, 409);
    }

    // PostgreSQL error 23503: Foreign key constraint violation (e.g. customer deletion with active tickets)
    else if (err.code === '23503') {
      let message = 'Foreign key constraint violation.';
      const detail = err.detail || '';
      if (detail.includes('is still referenced from table')) {
        message = 'Cannot delete or modify record because it is still referenced by existing related records (e.g. active service requests).';
      } else if (detail.includes('is not present in table')) {
        message = 'Referenced parent record does not exist in the database.';
      }
      error = new AppError(message, 400);
    }

    // PostgreSQL error 23514: Check constraint violation (e.g. invalid status, priority, or format)
    else if (err.code === '23514') {
      const constraint = err.constraint ? ` (${err.constraint})` : '';
      const message = `Validation constraint failed: Input data violates business rule constraints${constraint}.`;
      error = new AppError(message, 400);
    }

    // PostgreSQL error 22P02: Invalid text representation (e.g. non-numeric ID passed in integer path)
    else if (err.code === '22P02') {
      error = new AppError('Invalid input syntax for expected data type.', 400);
    }

    // JSON syntax error from express.json()
    else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      error = new AppError('Malformed JSON payload received.', 400);
    }
  }

  const isDevelopment = (process.env.NODE_ENV || 'development') === 'development';
  const statusCode = error.statusCode || 500;
  const status = error.status || 'error';

  // Unexpected or non-operational errors (500)
  if (!error.isOperational) {
    console.error('[Unhandled Server Error]:', err);

    return res.status(500).json({
      status: 'error',
      message: isDevelopment ? (err.message || 'Internal Server Error') : 'Internal Server Error',
      ...(isDevelopment && { stack: err.stack }),
    });
  }

  // Trusted operational errors
  return res.status(statusCode).json({
    status,
    message: error.message,
    ...(error.details && { details: error.details }),
    ...(isDevelopment && { stack: err.stack }),
  });
};

export default errorHandler;
