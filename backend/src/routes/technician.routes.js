import { Router } from 'express';
import { getTechnicians } from '../controllers/technician.controller.js';

const router = Router();

/**
 * @route   GET /api/technicians
 * @desc    List all technicians
 * @access  Public
 */
router.get('/', getTechnicians);

export default router;
