import AppError from '../utils/AppError.js';

/**
 * Reusable request validation middleware
 * Validates req.body, req.query, or req.params against declarative rules without external dependencies.
 *
 * @param {Object} schema - Validation schema containing target locations ('body', 'query', 'params')
 * @returns {Function} Express middleware function
 *
 * Example Schema:
 * {
 *   body: {
 *     name: { required: true, type: 'string', minLength: 1 },
 *     email: { type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Invalid email format' },
 *     status: { enum: ['Pending', 'In Progress', 'Completed'] }
 *   },
 *   params: {
 *     id: { required: true, pattern: /^\d+$/, patternMessage: 'ID must be an integer' }
 *   }
 * }
 */
export const validate = (schema) => (req, res, next) => {
  const errors = [];

  for (const [location, rules] of Object.entries(schema)) {
    const data = req[location] || {};

    for (const [field, rule] of Object.entries(rules)) {
      const value = data[field];
      const hasValue = value !== undefined && value !== null && value !== '';

      // Check required fields
      if (rule.required && !hasValue) {
        errors.push({
          location,
          field,
          message: `${field} is required.`,
        });
        continue;
      }

      // If value is provided, validate types and constraints
      if (hasValue) {
        // Type validation
        if (rule.type) {
          if (rule.type === 'string' && typeof value !== 'string') {
            errors.push({ location, field, message: `${field} must be a string.` });
            continue;
          }
          if (rule.type === 'number' && typeof value !== 'number') {
            errors.push({ location, field, message: `${field} must be a number.` });
            continue;
          }
          if (rule.type === 'boolean' && typeof value !== 'boolean') {
            errors.push({ location, field, message: `${field} must be a boolean.` });
            continue;
          }
          if (rule.type === 'array' && !Array.isArray(value)) {
            errors.push({ location, field, message: `${field} must be an array.` });
            continue;
          }
        }

        // String constraints
        if (typeof value === 'string') {
          const trimmed = value.trim();

          if (rule.minLength && trimmed.length < rule.minLength) {
            errors.push({
              location,
              field,
              message: `${field} must have at least ${rule.minLength} characters.`,
            });
          }

          if (rule.maxLength && trimmed.length > rule.maxLength) {
            errors.push({
              location,
              field,
              message: `${field} cannot exceed ${rule.maxLength} characters.`,
            });
          }

          if (rule.pattern && !rule.pattern.test(trimmed)) {
            errors.push({
              location,
              field,
              message: rule.patternMessage || `${field} format is invalid.`,
            });
          }

          if (rule.enum && !rule.enum.includes(trimmed)) {
            errors.push({
              location,
              field,
              message: `${field} must be one of: ${rule.enum.join(', ')}.`,
            });
          }
        }

        // Custom validation function
        if (typeof rule.custom === 'function') {
          const customError = rule.custom(value, data);
          if (customError) {
            errors.push({
              location,
              field,
              message: customError,
            });
          }
        }
      }
    }
  }

  if (errors.length > 0) {
    return next(new AppError('Validation failed. Please correct the specified fields.', 400, errors));
  }

  next();
};

export default validate;
