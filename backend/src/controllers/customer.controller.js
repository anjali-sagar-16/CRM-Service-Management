import { query } from '../config/db.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * Normalizes customer input fields:
 * - Trims text strings
 * - Converts empty or whitespace-only email/address to null
 * - Converts email to lowercase for case-insensitive consistency
 */
const sanitizeCustomerInput = (body) => {
  const sanitized = {};

  if (body.name !== undefined) {
    sanitized.name = typeof body.name === 'string' ? body.name.trim() : body.name;
  }
  if (body.phone !== undefined) {
    sanitized.phone = typeof body.phone === 'string' ? body.phone.trim() : body.phone;
  }
  if (body.organisation !== undefined) {
    sanitized.organisation = typeof body.organisation === 'string' ? body.organisation.trim() : body.organisation;
  }
  if (body.email !== undefined) {
    sanitized.email = typeof body.email === 'string' && body.email.trim().length > 0
      ? body.email.trim().toLowerCase()
      : null;
  }
  if (body.address !== undefined) {
    sanitized.address = typeof body.address === 'string' && body.address.trim().length > 0
      ? body.address.trim()
      : null;
  }

  return sanitized;
};

/**
 * @route   GET /api/customers
 * @desc    Get all customers with search and pagination support
 * @access  Public
 */
export const getCustomers = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const offset = (page - 1) * limit;
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  let countSql = 'SELECT COUNT(*)::int AS total FROM customers';
  let dataSql = `
    SELECT id, name, email, phone, organisation, address, created_at, updated_at
    FROM customers
  `;
  const countParams = [];
  const dataParams = [];

  if (search.length > 0) {
    const searchPattern = `%${search}%`;
    const searchCondition = `
      WHERE name ILIKE $1 
         OR email ILIKE $1 
         OR phone ILIKE $1 
         OR organisation ILIKE $1
    `;
    countSql += searchCondition;
    countParams.push(searchPattern);

    dataSql += `
      ${searchCondition}
      ORDER BY created_at DESC, id DESC
      LIMIT $2 OFFSET $3
    `;
    dataParams.push(searchPattern, limit, offset);
  } else {
    dataSql += `
      ORDER BY created_at DESC, id DESC
      LIMIT $1 OFFSET $2
    `;
    dataParams.push(limit, offset);
  }

  // Execute count and paginated query concurrently
  const [countResult, dataResult] = await Promise.all([
    query(countSql, countParams),
    query(dataSql, dataParams),
  ]);

  const total = countResult.rows[0]?.total || 0;
  const totalPages = Math.ceil(total / limit) || 1;

  res.status(200).json({
    status: 'success',
    results: dataResult.rows.length,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
    data: dataResult.rows,
  });
});

/**
 * @route   GET /api/customers/:id
 * @desc    Get single customer by ID
 * @access  Public
 */
export const getCustomerById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `SELECT id, name, email, phone, organisation, address, created_at, updated_at
     FROM customers
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    throw new AppError('Customer not found with the specified ID', 404);
  }

  res.status(200).json({
    status: 'success',
    data: result.rows[0],
  });
});

/**
 * @route   POST /api/customers
 * @desc    Create a new customer
 * @access  Public
 */
export const createCustomer = asyncHandler(async (req, res) => {
  // Disallow client modification of system-managed columns
  if (req.body.id !== undefined || req.body.created_at !== undefined || req.body.updated_at !== undefined) {
    throw new AppError('Specifying id, created_at, or updated_at on customer creation is not permitted.', 400);
  }

  const { name, phone, organisation, email, address } = sanitizeCustomerInput(req.body);

  const insertSql = `
    INSERT INTO customers (name, email, phone, organisation, address)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, name, email, phone, organisation, address, created_at, updated_at
  `;

  const result = await query(insertSql, [name, email, phone, organisation, address]);

  res.status(201).json({
    status: 'success',
    data: result.rows[0],
  });
});

/**
 * @route   PUT /api/customers/:id
 * @desc    Update an existing customer
 * @access  Public
 */
export const updateCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Disallow client modification of system-managed columns
  if (req.body.id !== undefined || req.body.created_at !== undefined || req.body.updated_at !== undefined) {
    throw new AppError('Modifying id, created_at, or updated_at is not permitted.', 400);
  }

  const sanitized = sanitizeCustomerInput(req.body);
  const updatableFields = ['name', 'phone', 'organisation', 'email', 'address'];

  // Check if at least one updatable field is provided
  const fieldsToUpdate = updatableFields.filter((field) => sanitized[field] !== undefined);
  if (fieldsToUpdate.length === 0) {
    throw new AppError('At least one updatable field must be provided in the request body.', 400);
  }

  const setClauses = [];
  const queryParams = [];
  let paramIndex = 1;

  for (const field of fieldsToUpdate) {
    setClauses.push(`${field} = $${paramIndex++}`);
    queryParams.push(sanitized[field]);
  }

  queryParams.push(id);
  const updateSql = `
    UPDATE customers
    SET ${setClauses.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING id, name, email, phone, organisation, address, created_at, updated_at
  `;

  const result = await query(updateSql, queryParams);

  if (result.rows.length === 0) {
    throw new AppError('Customer not found with the specified ID', 404);
  }

  res.status(200).json({
    status: 'success',
    data: result.rows[0],
  });
});

/**
 * @route   DELETE /api/customers/:id
 * @desc    Delete a customer
 * @access  Public
 */
export const deleteCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `DELETE FROM customers
     WHERE id = $1
     RETURNING id`,
    [id]
  );

  if (result.rows.length === 0) {
    throw new AppError('Customer not found with the specified ID', 404);
  }

  res.status(200).json({
    status: 'success',
    message: 'Customer deleted successfully.',
  });
});

/**
 * @route   GET /api/customers/:id/service-requests
 * @desc    Get all service requests belonging to a specific customer with pagination & optional status filter
 * @access  Public
 */
export const getCustomerServiceRequests = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // 1. Verify customer exists first
  const customerCheck = await query('SELECT id FROM customers WHERE id = $1', [id]);
  if (customerCheck.rows.length === 0) {
    throw new AppError('Customer not found with the specified ID', 404);
  }

  // 2. Pagination defaults & constraints
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const offset = (page - 1) * limit;

  // 3. Conditions & parameterized arrays
  const conditions = ['sr.customer_id = $1'];
  const countParams = [id];
  const dataParams = [id];
  let paramIndex = 2;

  if (req.query.status) {
    conditions.push(`sr.status = $${paramIndex}`);
    countParams.push(req.query.status.trim());
    dataParams.push(req.query.status.trim());
    paramIndex++;
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM service_requests sr
    ${whereClause}
  `;

  const dataSql = `
    SELECT 
      sr.id, 
      sr.customer_id, 
      sr.technician_id,
      t.name AS technician_name,
      t.email AS technician_email,
      sr.title, 
      sr.description, 
      sr.status, 
      sr.priority, 
      sr.impact,
      sr.urgency,
      sr.due_date, 
      sr.created_at, 
      sr.updated_at,
      (CASE 
        WHEN sr.due_date IS NOT NULL AND sr.due_date < CURRENT_TIMESTAMP AND sr.status != 'Completed' 
        THEN true 
        ELSE false 
      END) AS is_overdue
    FROM service_requests sr
    LEFT JOIN technicians t ON sr.technician_id = t.id
    ${whereClause}
    ORDER BY sr.created_at DESC, sr.id DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}
  `;

  dataParams.push(limit, offset);

  const [countResult, dataResult] = await Promise.all([
    query(countSql, countParams),
    query(dataSql, dataParams),
  ]);

  const total = countResult.rows[0]?.total || 0;
  const totalPages = Math.ceil(total / limit) || 1;

  res.status(200).json({
    status: 'success',
    results: dataResult.rows.length,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
    data: dataResult.rows,
  });
});

