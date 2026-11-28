/**
 * Custom Operational Application Error class
 * Represents predictable, client-facing operational errors with custom HTTP status codes.
 */
class AppError extends Error {
  /**
   * @param {string} message - Human-readable error explanation
   * @param {number} [statusCode=400] - Corresponding HTTP status code
   * @param {Array|Object|null} [details=null] - Optional detailed validation or constraint feedback
   */
  constructor(message, statusCode = 400, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.isOperational = true;
    this.details = details;

    Error.captureStackTrace(this, this.constructor);
  }
}

export default AppError;
