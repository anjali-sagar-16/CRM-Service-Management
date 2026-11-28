import { Router } from 'express';
import {
  getServiceRequests,
  getServiceRequestById,
  getServiceRequestHistory,
  createServiceRequest,
  updateServiceRequest,
  deleteServiceRequest,
} from '../controllers/serviceRequest.controller.js';
import {
  validateCreateServiceRequest,
  validateUpdateServiceRequest,
  validateServiceRequestId,
  validateGetServiceRequests,
} from '../validators/serviceRequest.validator.js';

const router = Router();

/**
 * @route   GET /api/service-requests
 * @desc    List service requests with search, filters (status, priority, customer_id), and pagination
 */
router.get('/', validateGetServiceRequests, getServiceRequests);

/**
 * @route   GET /api/service-requests/:id
 * @desc    Get single service request by ID with customer details
 */
router.get('/:id', validateServiceRequestId, getServiceRequestById);

/**
 * @route   GET /api/service-requests/:id/history
 * @desc    Get chronological status history for a service request
 */
router.get('/:id/history', validateServiceRequestId, getServiceRequestHistory);

/**
 * @route   POST /api/service-requests
 * @desc    Create a new service request and auto-record initial history (transactional)
 */
router.post('/', validateCreateServiceRequest, createServiceRequest);

/**
 * @route   PUT /api/service-requests/:id
 * @desc    Update service request details; records history if status changes (transactional)
 */
router.put('/:id', validateUpdateServiceRequest, updateServiceRequest);

/**
 * @route   DELETE /api/service-requests/:id
 * @desc    Delete service request (cascades associated history logs)
 */
router.delete('/:id', validateServiceRequestId, deleteServiceRequest);

export default router;
