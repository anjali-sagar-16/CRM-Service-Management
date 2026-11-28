import { Router } from 'express';
import { getDashboardStats } from '../controllers/dashboard.controller.js';

const router = Router();

/**
 * @route   GET /api/dashboard/stats
 * @desc    Get aggregated dashboard metrics for customers, service requests, status/priority breakdowns, and overdue count
 * @access  Public
 */
router.get('/stats', getDashboardStats);

export default router;
