import { query } from '../config/db.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * @route   GET /api/dashboard/stats
 * @desc    Retrieve aggregated CRM & service management dashboard metrics
 * @access  Public
 */
export const getDashboardStats = asyncHandler(async (req, res) => {
  const sql = `
    SELECT
      (SELECT COUNT(*)::int FROM customers) AS total_customers,
      COUNT(*)::int AS total_requests,
      COUNT(*) FILTER (WHERE status = 'Pending')::int AS pending,
      COUNT(*) FILTER (WHERE status = 'In Progress')::int AS in_progress,
      COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed,
      COUNT(*) FILTER (WHERE priority = 'Low')::int AS low,
      COUNT(*) FILTER (WHERE priority = 'Medium')::int AS medium,
      COUNT(*) FILTER (WHERE priority = 'High')::int AS high,
      COUNT(*) FILTER (WHERE priority = 'Critical')::int AS critical,
      COUNT(*) FILTER (
        WHERE due_date IS NOT NULL 
          AND due_date < CURRENT_TIMESTAMP 
          AND status != 'Completed'
      )::int AS overdue
    FROM service_requests;
  `;

  const result = await query(sql);
  const row = result.rows[0] || {};

  const totalCustomers = row.total_customers ?? 0;
  const totalRequests = row.total_requests ?? 0;
  const totalOverdue = row.overdue ?? 0;

  res.status(200).json({
    status: 'success',
    data: {
      total_customers: totalCustomers,
      total_service_requests: totalRequests,
      total_overdue: totalOverdue,
      critical_priority_requests: row.critical ?? 0,
      high_priority_requests: row.high ?? 0,
      customers: {
        total: totalCustomers,
      },
      service_requests: {
        total: totalRequests,
        overdue: totalOverdue,
        critical: row.critical ?? 0,
        high: row.high ?? 0,
        by_status: {
          Pending: row.pending ?? 0,
          'In Progress': row.in_progress ?? 0,
          Completed: row.completed ?? 0,
        },
        by_priority: {
          Low: row.low ?? 0,
          Medium: row.medium ?? 0,
          High: row.high ?? 0,
          Critical: row.critical ?? 0,
        },
      },
    },
  });
});
