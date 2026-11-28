/**
 * API Service for CRM & Service Management Frontend
 * Connects through the configured Vite development proxy to /api by default,
 * or through the production VITE_API_BASE_URL when configured.
 *
 * NOTE: VITE_API_BASE_URL expects only the backend origin (e.g. "https://api.crm.com"),
 * without an additional /api suffix, since API route paths already contain /api.
 */

const rawBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const API_BASE = rawBase.replace(/\/api$/i, '');
const apiUrl = (path) => `${API_BASE}${path}`;

async function handleResponse(response, fallbackMessage) {
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    const error = new Error(errorBody.message || `${fallbackMessage} (HTTP ${response.status})`);
    error.statusCode = response.status;
    error.status = errorBody.status;
    error.details = errorBody.details;
    throw error;
  }
  return response.json();
}

/**
 * Check backend and database live health status
 */
export async function fetchHealthCheck() {
  const response = await fetch(apiUrl('/api/health'), {
    headers: { 'Accept': 'application/json' },
  });
  return handleResponse(response, 'Failed to retrieve system health');
}

/**
 * Fetch high-level aggregated dashboard KPIs
 */
export async function fetchDashboardStats() {
  const response = await fetch(apiUrl('/api/dashboard/stats'), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to fetch dashboard statistics');
  return json.data;
}

/**
 * Fetch list of all registered technicians
 *
 * @returns {Promise<Array>}
 */
export async function fetchTechnicians() {
  const response = await fetch(apiUrl('/api/technicians'), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to fetch technician directory');
  return json.data || [];
}

/**
 * Fetch paginated list of customers with optional search filter
 *
 * @param {Object} options
 * @param {number} [options.page=1]
 * @param {number} [options.limit=10]
 * @param {string} [options.search='']
 * @returns {Promise<{ data: Array, pagination: Object, results: number }>}
 */
export async function fetchCustomers({ page = 1, limit = 10, search = '' } = {}) {
  const params = new URLSearchParams();
  if (page) params.append('page', page);
  if (limit) params.append('limit', limit);
  if (search && search.trim().length > 0) params.append('search', search.trim());

  const response = await fetch(apiUrl(`/api/customers?${params.toString()}`), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to fetch customer directory');
  return {
    data: json.data || [],
    pagination: json.pagination || { total: 0, page, limit, totalPages: 1 },
    results: json.results || 0,
  };
}

/**
 * Fetch single customer details by ID
 *
 * @param {string|number} id
 */
export async function fetchCustomerById(id) {
  const response = await fetch(apiUrl(`/api/customers/${id}`), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to retrieve customer details');
  return json.data;
}

/**
 * Create a new customer record
 *
 * @param {Object} customerData
 * @param {string} customerData.name
 * @param {string} customerData.phone
 * @param {string} customerData.organisation
 * @param {string} [customerData.email]
 * @param {string} [customerData.address]
 */
export async function createCustomer(customerData) {
  const response = await fetch(apiUrl('/api/customers'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(customerData),
  });
  const json = await handleResponse(response, 'Failed to create customer profile');
  return json.data;
}

/**
 * Update an existing customer record
 *
 * @param {string|number} id
 * @param {Object} customerData
 */
export async function updateCustomer(id, customerData) {
  const response = await fetch(apiUrl(`/api/customers/${id}`), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(customerData),
  });
  const json = await handleResponse(response, 'Failed to update customer details');
  return json.data;
}

/**
 * Delete a customer record
 *
 * @param {string|number} id
 */
export async function deleteCustomer(id) {
  const response = await fetch(apiUrl(`/api/customers/${id}`), {
    method: 'DELETE',
    headers: { 'Accept': 'application/json' },
  });
  return handleResponse(response, 'Failed to delete customer record');
}

/**
 * Fetch paginated list of service requests with search, filters, and overdue flag
 *
 * @param {Object} options
 * @param {number} [options.page=1]
 * @param {number} [options.limit=10]
 * @param {string} [options.search='']
 * @param {string} [options.status]
 * @param {string} [options.priority]
 * @param {number|string} [options.customer_id]
 * @param {string|boolean} [options.overdue]
 * @returns {Promise<{ data: Array, pagination: Object, results: number }>}
 */
export async function fetchServiceRequests({
  page = 1,
  limit = 10,
  search = '',
  status = '',
  priority = '',
  impact = '',
  urgency = '',
  customer_id = '',
  technician_id = '',
  overdue = '',
} = {}) {
  const params = new URLSearchParams();
  if (page) params.append('page', page);
  if (limit) params.append('limit', limit);
  if (search && search.trim().length > 0) params.append('search', search.trim());
  if (status && status.trim().length > 0) params.append('status', status.trim());
  if (priority && priority.trim().length > 0) params.append('priority', priority.trim());
  if (impact && impact.trim().length > 0) params.append('impact', impact.trim());
  if (urgency && urgency.trim().length > 0) params.append('urgency', urgency.trim());
  if (customer_id) params.append('customer_id', customer_id);
  if (technician_id) params.append('technician_id', technician_id);
  if (overdue !== '' && overdue !== undefined && overdue !== null) {
    params.append('overdue', String(overdue));
  }

  const response = await fetch(apiUrl(`/api/service-requests?${params.toString()}`), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to fetch service requests');
  return {
    data: json.data || [],
    pagination: json.pagination || { total: 0, page, limit, totalPages: 1 },
    results: json.results || 0,
  };
}

/**
 * Fetch a single service request with customer details
 *
 * @param {string|number} id
 */
export async function fetchServiceRequestById(id) {
  const response = await fetch(apiUrl(`/api/service-requests/${id}`), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to retrieve service request details');
  return json.data;
}

/**
 * Fetch chronological status history of a service request
 *
 * @param {string|number} id
 * @returns {Promise<Array>}
 */
export async function fetchServiceRequestHistory(id) {
  const response = await fetch(apiUrl(`/api/service-requests/${id}/history`), {
    headers: { 'Accept': 'application/json' },
  });
  const json = await handleResponse(response, 'Failed to retrieve service request history');
  return json.data || [];
}

/**
 * Create a new service request
 *
 * @param {Object} data
 * @param {number} data.customer_id
 * @param {string} data.title
 * @param {string} data.description
 * @param {string} [data.priority]
 * @param {string} [data.due_date]
 * @param {string} [data.status]
 */
export async function createServiceRequest(data) {
  const response = await fetch(apiUrl('/api/service-requests'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(data),
  });
  const json = await handleResponse(response, 'Failed to create service request');
  return json.data;
}

/**
 * Update an existing service request
 *
 * @param {string|number} id
 * @param {Object} data
 * @param {string} [data.title]
 * @param {string} [data.description]
 * @param {string} [data.status]
 * @param {string} [data.priority]
 * @param {string|null} [data.due_date]
 * @param {string} [data.activity_note]
 */
export async function updateServiceRequest(id, data) {
  const response = await fetch(apiUrl(`/api/service-requests/${id}`), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(data),
  });
  const json = await handleResponse(response, 'Failed to update service request');
  return json.data;
}

/**
 * Delete a service request
 *
 * @param {string|number} id
 */
export async function deleteServiceRequest(id) {
  const response = await fetch(apiUrl(`/api/service-requests/${id}`), {
    method: 'DELETE',
    headers: { 'Accept': 'application/json' },
  });
  return handleResponse(response, 'Failed to delete service request');
}
