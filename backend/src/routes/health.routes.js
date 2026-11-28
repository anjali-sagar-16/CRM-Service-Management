import { Router } from 'express';
import asyncHandler from '../utils/asyncHandler.js';
import { testConnection } from '../config/db.js';

const router = Router();

/**
 * @route   GET /api/health
 * @desc    Health check endpoint returning system status and PostgreSQL connectivity
 * @access  Public
 */
router.get(
  '/health',
  asyncHandler(async (req, res) => {
    const dbStatus = await testConnection();
    const isHealthy = dbStatus.connected;
    const statusCode = isHealthy ? 200 : 503;

    res.status(statusCode).json({
      status: isHealthy ? 'ok' : 'degraded',
      service: 'CRM and Service Management API',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      database: {
        status: isHealthy ? 'connected' : 'disconnected',
        ...(isHealthy
          ? { serverTime: dbStatus.timestamp }
          : { error: dbStatus.error }),
      },
    });
  })
);

export default router;
