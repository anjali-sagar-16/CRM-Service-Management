import validate from '../middlewares/validate.js';

const POSITIVE_INT_REGEX = /^[1-9]\d*$/;
const ALLOWED_STATUSES = ['Pending', 'In Progress', 'Completed'];
const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const ALLOWED_IMPACTS = ['Low', 'Medium', 'High'];
const ALLOWED_URGENCIES = ['Low', 'Medium', 'High'];

/**
 * Validation schema for creating a new service request
 */
export const validateCreateServiceRequest = validate({
  body: {
    customer_id: {
      required: true,
      custom: (val) => {
        const num = Number(val);
        if (!Number.isInteger(num) || num <= 0) {
          return 'customer_id must be a positive integer.';
        }
        return null;
      },
    },
    title: {
      required: true,
      type: 'string',
      minLength: 1,
      maxLength: 255,
      custom: (val) => (val && val.trim().length === 0 ? 'Title cannot be blank whitespace.' : null),
    },
    description: {
      required: true,
      type: 'string',
      minLength: 1,
      custom: (val) => (val && val.trim().length === 0 ? 'Description cannot be blank whitespace.' : null),
    },
    status: {
      type: 'string',
      enum: ALLOWED_STATUSES,
    },
    priority: {
      type: 'string',
      enum: ALLOWED_PRIORITIES,
    },
    impact: {
      type: 'string',
      enum: ALLOWED_IMPACTS,
    },
    urgency: {
      type: 'string',
      enum: ALLOWED_URGENCIES,
    },
    due_date: {
      custom: (val) => {
        if (val !== undefined && val !== null && val !== '') {
          if (typeof val !== 'string' || isNaN(Date.parse(val))) {
            return 'due_date must be a valid date string (e.g. YYYY-MM-DD or ISO 8601).';
          }
        }
        return null;
      },
    },
    technician_id: {
      custom: (val) => {
        if (val !== undefined && val !== null && val !== '') {
          const num = Number(val);
          if (!Number.isInteger(num) || num <= 0) {
            return 'technician_id must be a positive integer or null.';
          }
        }
        return null;
      },
    },
  },
});

/**
 * Validation schema for updating a service request
 */
export const validateUpdateServiceRequest = validate({
  params: {
    id: {
      required: true,
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Service request ID in URL parameter must be a positive integer.',
    },
  },
  body: {
    title: {
      type: 'string',
      minLength: 1,
      maxLength: 255,
      custom: (val) => (val && val.trim().length === 0 ? 'Title cannot be blank whitespace.' : null),
    },
    description: {
      type: 'string',
      minLength: 1,
      custom: (val) => (val && val.trim().length === 0 ? 'Description cannot be blank whitespace.' : null),
    },
    status: {
      type: 'string',
      enum: ALLOWED_STATUSES,
    },
    priority: {
      type: 'string',
      enum: ALLOWED_PRIORITIES,
    },
    impact: {
      type: 'string',
      enum: ALLOWED_IMPACTS,
    },
    urgency: {
      type: 'string',
      enum: ALLOWED_URGENCIES,
    },
    due_date: {
      custom: (val) => {
        if (val !== undefined && val !== null && val !== '') {
          if (typeof val !== 'string' || isNaN(Date.parse(val))) {
            return 'due_date must be a valid date string or null.';
          }
        }
        return null;
      },
    },
    technician_id: {
      custom: (val) => {
        if (val !== undefined && val !== null && val !== '' && val !== 'unassigned') {
          const num = Number(val);
          if (!Number.isInteger(num) || num <= 0) {
            return 'technician_id must be a positive integer or null.';
          }
        }
        return null;
      },
    },
    activity_note: {
      type: 'string',
      maxLength: 2000,
    },
  },
});

/**
 * Validation schema for routes parameterized only with :id
 */
export const validateServiceRequestId = validate({
  params: {
    id: {
      required: true,
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Service request ID in URL parameter must be a positive integer.',
    },
  },
});

/**
 * Validation schema for querying / filtering service requests
 */
export const validateGetServiceRequests = validate({
  query: {
    page: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter page must be a positive integer greater than 0.',
    },
    limit: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter limit must be a positive integer greater than 0.',
    },
    customer_id: {
      pattern: POSITIVE_INT_REGEX,
      patternMessage: 'Query parameter customer_id must be a positive integer.',
    },
    technician_id: {
      custom: (val) => {
        if (val !== undefined && val !== null && val !== '') {
          if (val === 'unassigned') return null;
          const num = Number(val);
          if (!Number.isInteger(num) || num <= 0) {
            return 'Query parameter technician_id must be a positive integer or "unassigned".';
          }
        }
        return null;
      },
    },
    status: {
      enum: ALLOWED_STATUSES,
    },
    priority: {
      enum: ALLOWED_PRIORITIES,
    },
    impact: {
      enum: ALLOWED_IMPACTS,
    },
    urgency: {
      enum: ALLOWED_URGENCIES,
    },
    overdue: {
      enum: ['true', 'false'],
    },
  },
});
