/**
 * Wraps an async express route handler or middleware to automatically catch
 * rejected promises and forward them to the next(err) error-handling middleware.
 *
 * @param {Function} fn - Async Express handler (req, res, next)
 * @returns {Function} Express middleware function
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export default asyncHandler;
