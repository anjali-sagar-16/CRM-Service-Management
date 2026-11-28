import { Router } from 'express';
import {
  getCustomers,
  getCustomerById,
  getCustomerServiceRequests,
  createCustomer,
  updateCustomer,
  deleteCustomer,
} from '../controllers/customer.controller.js';
import {
  validateCreateCustomer,
  validateUpdateCustomer,
  validateCustomerId,
  validateGetCustomers,
  validateGetCustomerServiceRequests,
} from '../validators/customer.validator.js';

const router = Router();

/**
 * @route   GET /api/customers
 * @desc    Get all customers with optional search & pagination
 */
router.get('/', validateGetCustomers, getCustomers);

/**
 * @route   GET /api/customers/:id
 * @desc    Get single customer by ID
 */
router.get('/:id', validateCustomerId, getCustomerById);

/**
 * @route   GET /api/customers/:id/service-requests
 * @desc    Get all service requests belonging to a customer
 */
router.get('/:id/service-requests', validateGetCustomerServiceRequests, getCustomerServiceRequests);

/**
 * @route   POST /api/customers
 * @desc    Create a new customer
 */
router.post('/', validateCreateCustomer, createCustomer);

/**
 * @route   PUT /api/customers/:id
 * @desc    Update customer details
 */
router.put('/:id', validateUpdateCustomer, updateCustomer);

/**
 * @route   DELETE /api/customers/:id
 * @desc    Delete a customer (blocked if active service requests exist)
 */
router.delete('/:id', validateCustomerId, deleteCustomer);

export default router;
