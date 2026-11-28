import validate from '../middlewares/validate.js';

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$/;
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;

/**
 * Validation schema for creating a new customer
 */
export const validateCreateCustomer = validate({
  body: {
    name: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 255,
      custom: (val) => (val && val.trim().length === 0 ? 'Name cannot be empty or blank whitespace.' : null),
    },
    phone: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 50,
      custom: (val) => (val && val.trim().length === 0 ? 'Phone cannot be empty or blank whitespace.' : null),
    },
    organisation: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 255,
      custom: (val) => (val && val.trim().length === 0 ? 'Organisation cannot be empty or blank whitespace.' : null),
    },
    email: {
      type: 'string',
      pattern: EMAIL_REGEX,
      patternMessage: 'Email must be a valid email address format (e.g. user@domain.com).',
    },
    address: {
      type: 'string',
      maxLength: 1000,
    },
  },
});

/**
 * Validation schema for updating an existing customer
 */
export const validateUpdateCustomer = validate({
  params: {
    id: {
      required: true,
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Customer ID in URL parameter must be a positive integer.',
    },
  },
  body: {
    name: {
      type: 'string',
      minLength: 1,
      maxLength: 255,
      custom: (val) => (val && val.trim().length === 0 ? 'Name cannot be empty or blank whitespace.' : null),
    },
    phone: {
      type: 'string',
      minLength: 1,
      maxLength: 50,
      custom: (val) => (val && val.trim().length === 0 ? 'Phone cannot be empty or blank whitespace.' : null),
    },
    organisation: {
      type: 'string',
      minLength: 1,
      maxLength: 255,
      custom: (val) => (val && val.trim().length === 0 ? 'Organisation cannot be empty or blank whitespace.' : null),
    },
    email: {
      type: 'string',
      pattern: EMAIL_REGEX,
      patternMessage: 'Email must be a valid email address format (e.g. user@domain.com).',
    },
    address: {
      type: 'string',
      maxLength: 1000,
    },
  },
});

/**
 * Validation schema for operations requiring only customer ID in URL parameter
 */
export const validateCustomerId = validate({
  params: {
    id: {
      required: true,
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Customer ID in URL parameter must be a positive integer.',
    },
  },
});

/**
 * Validation schema for listing customers (pagination query parameters)
 */
export const validateGetCustomers = validate({
  query: {
    page: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter page must be a positive integer greater than 0.',
    },
    limit: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter limit must be a positive integer greater than 0.',
    },
  },
});

const ALLOWED_STATUSES = ['Pending', 'In Progress', 'Completed'];

/**
 * Validation schema for retrieving service requests for a specific customer
 */
export const validateGetCustomerServiceRequests = validate({
  params: {
    id: {
      required: true,
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Customer ID in URL parameter must be a positive integer.',
    },
  },
  query: {
    page: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter page must be a positive integer greater than 0.',
    },
    limit: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter limit must be a positive integer greater than 0.',
    },
    status: {
      enum: ALLOWED_STATUSES,
    },
  },
});

