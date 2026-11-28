import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { calculatePriority, inferImpactUrgency } from '../utils/priorityCalculator.js';

/**
 * @route   GET /api/service-requests
 * @desc    List service requests with search, filtering, and pagination
 * @access  Public
 */
export const getServiceRequests = asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const offset = (page - 1) * limit;

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const { status, priority, customer_id, technician_id, impact, urgency, overdue } = req.query;

  const conditions = [];
  const countParams = [];
  const dataParams = [];
  let paramIndex = 1;

  if (search.length > 0) {
    const searchPattern = `%${search}%`;
    conditions.push(`(sr.title ILIKE $${paramIndex} OR sr.description ILIKE $${paramIndex} OR c.name ILIKE $${paramIndex} OR t.name ILIKE $${paramIndex})`);
    countParams.push(searchPattern);
    dataParams.push(searchPattern);
    paramIndex++;
  }

  if (status) {
    conditions.push(`sr.status = $${paramIndex}`);
    countParams.push(status.trim());
    dataParams.push(status.trim());
    paramIndex++;
  }

  if (priority) {
    conditions.push(`sr.priority = $${paramIndex}`);
    countParams.push(priority.trim());
    dataParams.push(priority.trim());
    paramIndex++;
  }

  if (impact) {
    conditions.push(`sr.impact = $${paramIndex}`);
    countParams.push(impact.trim());
    dataParams.push(impact.trim());
    paramIndex++;
  }

  if (urgency) {
    conditions.push(`sr.urgency = $${paramIndex}`);
    countParams.push(urgency.trim());
    dataParams.push(urgency.trim());
    paramIndex++;
  }

  if (customer_id) {
    conditions.push(`sr.customer_id = $${paramIndex}`);
    countParams.push(customer_id);
    dataParams.push(customer_id);
    paramIndex++;
  }

  if (technician_id) {
    if (technician_id === 'unassigned') {
      conditions.push('sr.technician_id IS NULL');
    } else {
      conditions.push(`sr.technician_id = $${paramIndex}`);
      countParams.push(technician_id);
      dataParams.push(technician_id);
      paramIndex++;
    }
  }

  if (overdue !== undefined && typeof overdue === 'string') {
    const overdueNormalized = overdue.trim().toLowerCase();
    if (overdueNormalized === 'true' || overdueNormalized === 'false') {
      const isOverdue = overdueNormalized === 'true';
      conditions.push(`(CASE WHEN sr.due_date IS NOT NULL AND sr.due_date < CURRENT_TIMESTAMP AND sr.status != 'Completed' THEN true ELSE false END) = $${paramIndex}`);
      countParams.push(isOverdue);
      dataParams.push(isOverdue);
      paramIndex++;
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*)::int AS total
    FROM service_requests sr
    JOIN customers c ON sr.customer_id = c.id
    LEFT JOIN technicians t ON sr.technician_id = t.id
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
      END) AS is_overdue,
      c.name AS customer_name,
      c.organisation AS customer_organisation,
      c.email AS customer_email,
      c.phone AS customer_phone
    FROM service_requests sr
    JOIN customers c ON sr.customer_id = c.id
    LEFT JOIN technicians t ON sr.technician_id = t.id
    ${whereClause}
    ORDER BY sr.created_at DESC, sr.id DESC
    LIMIT $${paramIndex++} OFFSET $${paramIndex++}
  `;

  dataParams.push(limit, offset);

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
 * @route   GET /api/service-requests/:id
 * @desc    Get single service request with customer details
 * @access  Public
 */
export const getServiceRequestById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const sql = `
    SELECT 
      sr.id, 
      sr.customer_id, 
      sr.technician_id,
      t.name AS technician_name,
      t.email AS technician_email,
      t.phone AS technician_phone,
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
      END) AS is_overdue,
      c.name AS customer_name,
      c.organisation AS customer_organisation,
      c.email AS customer_email,
      c.phone AS customer_phone
    FROM service_requests sr
    JOIN customers c ON sr.customer_id = c.id
    LEFT JOIN technicians t ON sr.technician_id = t.id
    WHERE sr.id = $1
  `;

  const result = await query(sql, [id]);

  if (result.rows.length === 0) {
    throw new AppError('Service request not found with the specified ID', 404);
  }

  res.status(200).json({
    status: 'success',
    data: result.rows[0],
  });
});

/**
 * @route   GET /api/service-requests/:id/history
 * @desc    Get history timeline for a service request in chronological order
 * @access  Public
 */
export const getServiceRequestHistory = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // First verify the service request exists
  const requestCheck = await query('SELECT id FROM service_requests WHERE id = $1', [id]);
  if (requestCheck.rows.length === 0) {
    throw new AppError('Service request not found with the specified ID', 404);
  }

  const sql = `
    SELECT id, service_request_id, previous_status, new_status, activity_note, changed_at
    FROM service_history
    WHERE service_request_id = $1
    ORDER BY changed_at ASC, id ASC
  `;

  const result = await query(sql, [id]);

  res.status(200).json({
    status: 'success',
    results: result.rows.length,
    data: result.rows,
  });
});

/**
 * @route   POST /api/service-requests
 * @desc    Create a service request and auto-create initial service_history record in one transaction
 * @access  Public
 */
export const createServiceRequest = asyncHandler(async (req, res) => {
  // Reject attempts to specify system-managed columns
  if (req.body.id !== undefined || req.body.created_at !== undefined || req.body.updated_at !== undefined) {
    throw new AppError('Specifying id, created_at, or updated_at on creation is not permitted.', 400);
  }

  const { customer_id, title, description, status, priority, due_date, technician_id, impact, urgency } = req.body;

  const trimmedTitle = typeof title === 'string' ? title.trim() : title;
  const trimmedDescription = typeof description === 'string' ? description.trim() : description;
  const finalStatus = typeof status === 'string' && status.trim() !== '' ? status.trim() : 'Pending';
  const finalDueDate = due_date && typeof due_date === 'string' && due_date.trim() !== ''
    ? new Date(due_date).toISOString()
    : null;

  // Determine impact, urgency, and derived priority
  let finalImpact = typeof impact === 'string' && impact.trim() !== '' ? impact.trim() : null;
  let finalUrgency = typeof urgency === 'string' && urgency.trim() !== '' ? urgency.trim() : null;
  let finalPriority;

  if (finalImpact && finalUrgency) {
    // Both provided: calculate priority automatically (overriding any manual priority input)
    finalPriority = calculatePriority(finalImpact, finalUrgency);
  } else if (finalImpact && !finalUrgency) {
    finalUrgency = 'Medium';
    finalPriority = calculatePriority(finalImpact, finalUrgency);
  } else if (!finalImpact && finalUrgency) {
    finalImpact = 'Medium';
    finalPriority = calculatePriority(finalImpact, finalUrgency);
  } else if (priority && typeof priority === 'string' && priority.trim() !== '') {
    // Backward-compatibility: infer impact & urgency from provided priority
    finalPriority = priority.trim();
    const inferred = inferImpactUrgency(finalPriority);
    finalImpact = inferred.impact;
    finalUrgency = inferred.urgency;
  } else {
    // Default to Medium for all
    finalImpact = 'Medium';
    finalUrgency = 'Medium';
    finalPriority = 'Medium';
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Verify customer exists
    const customerCheck = await client.query(
      'SELECT id, name, organisation FROM customers WHERE id = $1',
      [customer_id]
    );

    if (customerCheck.rows.length === 0) {
      throw new AppError('Customer with the specified customer_id does not exist', 404);
    }

    // 2. Validate technician if provided
    let assignedTechnician = null;
    let finalTechnicianId = null;
    if (technician_id !== undefined && technician_id !== null && technician_id !== '') {
      const parsedTechId = Number(technician_id);
      const techCheck = await client.query('SELECT id, name, email FROM technicians WHERE id = $1', [parsedTechId]);
      if (techCheck.rows.length === 0) {
        throw new AppError('Technician with the specified technician_id does not exist', 404);
      }
      assignedTechnician = techCheck.rows[0];
      finalTechnicianId = assignedTechnician.id;
    }

    // 3. Insert service request
    const insertRequestSql = `
      INSERT INTO service_requests (customer_id, title, description, status, priority, impact, urgency, due_date, technician_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING 
        id, 
        customer_id, 
        technician_id,
        title, 
        description, 
        status, 
        priority, 
        impact,
        urgency,
        due_date, 
        created_at, 
        updated_at,
        (CASE WHEN due_date IS NOT NULL AND due_date < CURRENT_TIMESTAMP AND status != 'Completed' THEN true ELSE false END) AS is_overdue
    `;

    const requestRes = await client.query(insertRequestSql, [
      customer_id,
      trimmedTitle,
      trimmedDescription,
      finalStatus,
      finalPriority,
      finalImpact,
      finalUrgency,
      finalDueDate,
      finalTechnicianId,
    ]);

    const createdRequest = requestRes.rows[0];

    // 4. Insert initial service history entry (previous_status NULL)
    const initialNote = assignedTechnician ? `Ticket created; Assigned to ${assignedTechnician.name}` : 'Ticket created';
    const insertHistorySql = `
      INSERT INTO service_history (service_request_id, previous_status, new_status, activity_note)
      VALUES ($1, $2, $3, $4)
      RETURNING id, service_request_id, previous_status, new_status, activity_note, changed_at
    `;

    await client.query(insertHistorySql, [
      createdRequest.id,
      null,
      finalStatus,
      initialNote,
    ]);

    await client.query('COMMIT');

    // Append customer & technician context
    createdRequest.impact = finalImpact;
    createdRequest.urgency = finalUrgency;
    createdRequest.customer_name = customerCheck.rows[0].name;
    createdRequest.customer_organisation = customerCheck.rows[0].organisation;
    createdRequest.technician_name = assignedTechnician ? assignedTechnician.name : null;
    createdRequest.technician_email = assignedTechnician ? assignedTechnician.email : null;

    res.status(201).json({
      status: 'success',
      data: createdRequest,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

/**
 * @route   PUT /api/service-requests/:id
 * @desc    Update service request details; if status or technician changes, log service_history entry
 * @access  Public
 */
export const updateServiceRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Reject attempts to modify forbidden/immutable columns
  if (
    req.body.id !== undefined ||
    req.body.customer_id !== undefined ||
    req.body.created_at !== undefined ||
    req.body.updated_at !== undefined
  ) {
    throw new AppError('Modifying id, customer_id, created_at, or updated_at is not permitted.', 400);
  }

  const updatableFields = ['title', 'description', 'status', 'priority', 'impact', 'urgency', 'due_date', 'technician_id', 'activity_note'];
  const hasUpdatableField = updatableFields.some((field) => req.body[field] !== undefined);

  if (!hasUpdatableField) {
    throw new AppError('At least one updatable field must be provided in the request body.', 400);
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Fetch current request state and lock row for update
    const currentRes = await client.query(
      'SELECT id, status, priority, impact, urgency, customer_id, technician_id FROM service_requests WHERE id = $1 FOR UPDATE',
      [id]
    );

    if (currentRes.rows.length === 0) {
      throw new AppError('Service request not found with the specified ID', 404);
    }

    const previousStatus = currentRes.rows[0].status;
    const requestedStatus = typeof req.body.status === 'string' ? req.body.status.trim() : undefined;
    const statusChanged = requestedStatus !== undefined && requestedStatus !== previousStatus;

    const currentImpact = currentRes.rows[0].impact || 'Medium';
    const currentUrgency = currentRes.rows[0].urgency || 'Medium';
    const currentPriority = currentRes.rows[0].priority;

    let newImpact = currentImpact;
    let newUrgency = currentUrgency;
    let priorityChanged = false;
    let impactOrUrgencyProvided = false;

    // 2. Build dynamic parameterized UPDATE clause
    const setClauses = [];
    const queryParams = [];
    let paramIndex = 1;

    if (req.body.title !== undefined) {
      setClauses.push(`title = $${paramIndex++}`);
      queryParams.push(typeof req.body.title === 'string' ? req.body.title.trim() : req.body.title);
    }
    if (req.body.description !== undefined) {
      setClauses.push(`description = $${paramIndex++}`);
      queryParams.push(typeof req.body.description === 'string' ? req.body.description.trim() : req.body.description);
    }
    if (requestedStatus !== undefined) {
      setClauses.push(`status = $${paramIndex++}`);
      queryParams.push(requestedStatus);
    }
    if (req.body.due_date !== undefined) {
      const dateVal = req.body.due_date && typeof req.body.due_date === 'string' && req.body.due_date.trim() !== ''
        ? new Date(req.body.due_date).toISOString()
        : null;
      setClauses.push(`due_date = $${paramIndex++}`);
      queryParams.push(dateVal);
    }

    if (req.body.impact !== undefined) {
      newImpact = typeof req.body.impact === 'string' && req.body.impact.trim() !== '' ? req.body.impact.trim() : currentImpact;
      setClauses.push(`impact = $${paramIndex++}`);
      queryParams.push(newImpact);
      impactOrUrgencyProvided = true;
    }
    if (req.body.urgency !== undefined) {
      newUrgency = typeof req.body.urgency === 'string' && req.body.urgency.trim() !== '' ? req.body.urgency.trim() : currentUrgency;
      setClauses.push(`urgency = $${paramIndex++}`);
      queryParams.push(newUrgency);
      impactOrUrgencyProvided = true;
    }

    let calculatedPriority = currentPriority;
    if (impactOrUrgencyProvided) {
      calculatedPriority = calculatePriority(newImpact, newUrgency);
      setClauses.push(`priority = $${paramIndex++}`);
      queryParams.push(calculatedPriority);
      if (calculatedPriority !== currentPriority) {
        priorityChanged = true;
      }
    } else if (req.body.priority !== undefined) {
      calculatedPriority = typeof req.body.priority === 'string' ? req.body.priority.trim() : currentPriority;
      const inferred = inferImpactUrgency(calculatedPriority);
      newImpact = inferred.impact;
      newUrgency = inferred.urgency;
      setClauses.push(`priority = $${paramIndex++}`);
      queryParams.push(calculatedPriority);
      setClauses.push(`impact = $${paramIndex++}`);
      queryParams.push(newImpact);
      setClauses.push(`urgency = $${paramIndex++}`);
      queryParams.push(newUrgency);
      if (calculatedPriority !== currentPriority) {
        priorityChanged = true;
      }
    }

    let technicianChanged = false;
    let newTechnician = null;
    let newTechnicianId = null;

    if (req.body.technician_id !== undefined) {
      if (req.body.technician_id === null || req.body.technician_id === '' || req.body.technician_id === 'unassigned') {
        newTechnicianId = null;
      } else {
        const parsedTechId = Number(req.body.technician_id);
        const techCheck = await client.query('SELECT id, name, email FROM technicians WHERE id = $1', [parsedTechId]);
        if (techCheck.rows.length === 0) {
          throw new AppError('Technician with the specified technician_id does not exist', 404);
        }
        newTechnician = techCheck.rows[0];
        newTechnicianId = newTechnician.id;
      }

      const currentTechId = currentRes.rows[0].technician_id !== null ? Number(currentRes.rows[0].technician_id) : null;
      if (newTechnicianId !== currentTechId) {
        technicianChanged = true;
      }

      setClauses.push(`technician_id = $${paramIndex++}`);
      queryParams.push(newTechnicianId);
    }

    // Only execute UPDATE if at least one column is modified
    if (setClauses.length > 0) {
      queryParams.push(id);
      const updateSql = `
        UPDATE service_requests
        SET ${setClauses.join(', ')}
        WHERE id = $${paramIndex}
      `;
      await client.query(updateSql, queryParams);
    }

    // 3. Log history record if status, priority (via impact/urgency), or technician changed, or if explicit note provided
    if (statusChanged || technicianChanged || (priorityChanged && impactOrUrgencyProvided) || (req.body.activity_note && req.body.activity_note.trim().length > 0)) {
      const noteParts = [];
      if (statusChanged) {
        noteParts.push(`Status changed from ${previousStatus} to ${requestedStatus}`);
      }
      if (priorityChanged && impactOrUrgencyProvided) {
        noteParts.push(`Priority recalculated to ${calculatedPriority} (Impact: ${newImpact}, Urgency: ${newUrgency})`);
      }
      if (technicianChanged) {
        noteParts.push(newTechnician ? `Assigned to technician ${newTechnician.name}` : 'Technician unassigned');
      }

      let defaultNote = noteParts.join('; ');
      if (!defaultNote) {
        defaultNote = req.body.activity_note?.trim() || 'Ticket updated';
      }

      const activityNote = typeof req.body.activity_note === 'string' && req.body.activity_note.trim().length > 0
        ? req.body.activity_note.trim()
        : defaultNote;

      const nextStatus = statusChanged ? requestedStatus : previousStatus;

      const insertHistorySql = `
        INSERT INTO service_history (service_request_id, previous_status, new_status, activity_note)
        VALUES ($1, $2, $3, $4)
      `;

      await client.query(insertHistorySql, [id, previousStatus, nextStatus, activityNote]);
    }

    // 4. Fetch full updated ticket with customer & technician joins
    const fullRes = await client.query(`
      SELECT 
        sr.id, 
        sr.customer_id, 
        sr.technician_id,
        sr.title, 
        sr.description, 
        sr.status, 
        sr.priority, 
        sr.impact,
        sr.urgency,
        sr.due_date, 
        sr.created_at, 
        sr.updated_at,
        (CASE WHEN sr.due_date IS NOT NULL AND sr.due_date < CURRENT_TIMESTAMP AND sr.status != 'Completed' THEN true ELSE false END) AS is_overdue,
        c.name AS customer_name,
        c.organisation AS customer_organisation,
        c.email AS customer_email,
        c.phone AS customer_phone,
        t.name AS technician_name,
        t.email AS technician_email
      FROM service_requests sr
      JOIN customers c ON sr.customer_id = c.id
      LEFT JOIN technicians t ON sr.technician_id = t.id
      WHERE sr.id = $1
    `, [id]);

    await client.query('COMMIT');

    res.status(200).json({
      status: 'success',
      data: fullRes.rows[0],
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

/**
 * @route   DELETE /api/service-requests/:id
 * @desc    Delete a service request (its service_history is cascade-deleted)
 * @access  Public
 */
export const deleteServiceRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const result = await query(
    `DELETE FROM service_requests
     WHERE id = $1
     RETURNING id`,
    [id]
  );

  if (result.rows.length === 0) {
    throw new AppError('Service request not found with the specified ID', 404);
  }

  res.status(200).json({
    status: 'success',
    message: 'Service request deleted successfully.',
  });
});
