import { query } from '../config/db.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * @route   GET /api/technicians
 * @desc    Retrieve all registered technicians for assignment
 * @access  Public
 */
export const getTechnicians = asyncHandler(async (req, res) => {
  const result = await query(
    'SELECT id, name, email, phone, created_at FROM technicians ORDER BY name ASC, id ASC'
  );

  res.status(200).json({
    status: 'success',
    results: result.rows.length,
    data: result.rows,
  });
});
