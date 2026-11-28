import http from 'http';
import app from '../src/app.js';
import pool, { query } from '../src/config/db.js';

// Helper to make HTTP requests
function request(port, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      method,
      hostname: 'localhost',
      port,
      path,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, headers: res.headers, body: json });
        } catch {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runCustomerTests() {
  console.log('=== Starting Customer CRUD API Focused Test Suite ===');
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ✗ FAIL: ${message}`);
      failed++;
    }
  }

  // Start app on dynamic port
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;

  try {
    // Clean up test data if any
    await query("DELETE FROM service_history WHERE activity_note LIKE '%[TEST]%'");
    await query("DELETE FROM service_requests WHERE title LIKE '%[TEST]%'");
    await query("DELETE FROM customers WHERE organisation LIKE '%[TEST]%' OR email LIKE '%@crmtest.com%'");

    let createdCustomerId1;
    let createdCustomerId2;

    // --------------------------------------------------------------------------
    // Test 1: POST /api/customers - Create Customer with all fields
    // --------------------------------------------------------------------------
    console.log('\n[1] POST /api/customers - Successful Creation:');
    const createRes1 = await request(port, 'POST', '/api/customers', {
      name: '  Acme Admin  ',
      email: '  Admin@CRMTest.COM  ',
      phone: '  +1-555-0100  ',
      organisation: '  Acme Corp [TEST]  ',
      address: '  100 Industrial Parkway  ',
    });

    assert(createRes1.status === 201, 'HTTP 201 Created');
    assert(createRes1.body.status === 'success', 'Status is "success"');
    assert(createRes1.body.data?.name === 'Acme Admin', 'Name trimmed properly');
    assert(createRes1.body.data?.email === 'admin@crmtest.com', 'Email trimmed and lowercased');
    assert(createRes1.body.data?.phone === '+1-555-0100', 'Phone trimmed properly');
    assert(createRes1.body.data?.organisation === 'Acme Corp [TEST]', 'Organisation trimmed properly');
    assert(createRes1.body.data?.address === '100 Industrial Parkway', 'Address trimmed properly');
    assert(!!createRes1.body.data?.id, 'Customer ID generated');
    assert(!!createRes1.body.data?.created_at, 'created_at generated');
    assert(!!createRes1.body.data?.updated_at, 'updated_at generated');
    createdCustomerId1 = createRes1.body.data.id;

    // --------------------------------------------------------------------------
    // Test 2: POST /api/customers - Optional Email & Address as NULL
    // --------------------------------------------------------------------------
    console.log('\n[2] POST /api/customers - Optional Email and Address as NULL:');
    const createRes2 = await request(port, 'POST', '/api/customers', {
      name: 'Beta User',
      phone: '+1-555-0200',
      organisation: 'Beta Logistics [TEST]',
      email: '', // Empty string should sanitize to null
      address: '',
    });

    assert(createRes2.status === 201, 'HTTP 201 Created for customer without email/address');
    assert(createRes2.body.data?.email === null, 'Empty email converted to null');
    assert(createRes2.body.data?.address === null, 'Empty address converted to null');
    createdCustomerId2 = createRes2.body.data.id;

    // --------------------------------------------------------------------------
    // Test 3: POST /api/customers - Input Validation Failures
    // --------------------------------------------------------------------------
    console.log('\n[3] POST /api/customers - Validation Failures:');
    const invalidBodyRes = await request(port, 'POST', '/api/customers', {
      name: '',
      phone: '   ',
      email: 'invalid-email-format',
      // missing organisation
    });

    assert(invalidBodyRes.status === 400, 'HTTP 400 for invalid/missing fields');
    assert(invalidBodyRes.body.status === 'fail', 'Status is "fail"');
    assert(Array.isArray(invalidBodyRes.body.details), 'Field-level error details provided');
    const errorFields = invalidBodyRes.body.details.map((d) => d.field);
    assert(errorFields.includes('name'), 'Name validation error caught');
    assert(errorFields.includes('phone'), 'Phone validation error caught');
    assert(errorFields.includes('organisation'), 'Organisation required error caught');
    assert(errorFields.includes('email'), 'Email format error caught');

    // --------------------------------------------------------------------------
    // Test 4: POST /api/customers - Case-Insensitive Duplicate Email (409 Conflict)
    // --------------------------------------------------------------------------
    console.log('\n[4] POST /api/customers - Case-Insensitive Duplicate Email:');
    const duplicateEmailRes = await request(port, 'POST', '/api/customers', {
      name: 'Duplicate User',
      email: 'ADMIN@crmtest.com', // Matches Admin@CRMTest.COM
      phone: '+1-555-0300',
      organisation: 'Acme Subsidiary [TEST]',
    });

    assert(duplicateEmailRes.status === 409, 'HTTP 409 Conflict for duplicate email');
    assert(duplicateEmailRes.body.status === 'fail', 'Status is "fail"');
    assert(duplicateEmailRes.body.message.includes('already exists'), 'Duplicate email error message formatted');

    // --------------------------------------------------------------------------
    // Test 5: GET /api/customers - List with Pagination
    // --------------------------------------------------------------------------
    console.log('\n[5] GET /api/customers - List & Pagination:');
    const listRes = await request(port, 'GET', '/api/customers?page=1&limit=2');
    assert(listRes.status === 200, 'HTTP 200 OK');
    assert(listRes.body.status === 'success', 'Status is "success"');
    assert(listRes.body.pagination?.page === 1, 'Pagination page is 1');
    assert(listRes.body.pagination?.limit === 2, 'Pagination limit is 2');
    assert(listRes.body.pagination?.total >= 2, 'Total count reflects created items');
    assert(listRes.body.pagination?.totalPages >= 1, 'Total pages calculated');
    assert(Array.isArray(listRes.body.data), 'data is an array');

    // --------------------------------------------------------------------------
    // Test 6: GET /api/customers?search=... - Search Filter
    // --------------------------------------------------------------------------
    console.log('\n[6] GET /api/customers - Search Filtering:');
    const searchByNameRes = await request(port, 'GET', '/api/customers?search=Acme');
    assert(searchByNameRes.status === 200, 'Search by name returns HTTP 200');
    assert(searchByNameRes.body.data.some((c) => c.name === 'Acme Admin'), 'Found Acme Admin');

    const searchByEmailRes = await request(port, 'GET', '/api/customers?search=admin@crmtest.com');
    assert(searchByEmailRes.body.data.some((c) => c.email === 'admin@crmtest.com'), 'Found by email search');

    const searchByPhoneRes = await request(port, 'GET', '/api/customers?search=0200');
    assert(searchByPhoneRes.body.data.some((c) => c.phone === '+1-555-0200'), 'Found by phone search');

    const searchByOrgRes = await request(port, 'GET', '/api/customers?search=Beta%20Logistics');
    assert(searchByOrgRes.body.data.some((c) => c.organisation === 'Beta Logistics [TEST]'), 'Found by organisation search');

    // --------------------------------------------------------------------------
    // Test 7: GET /api/customers/:id - Retrieve Single Customer
    // --------------------------------------------------------------------------
    console.log('\n[7] GET /api/customers/:id - Retrieve Single Customer:');
    const getOneRes = await request(port, 'GET', `/api/customers/${createdCustomerId1}`);
    assert(getOneRes.status === 200, 'HTTP 200 OK');
    assert(getOneRes.body.data?.id === createdCustomerId1, 'Returned correct customer ID');
    assert(getOneRes.body.data?.name === 'Acme Admin', 'Returned correct customer name');

    // --------------------------------------------------------------------------
    // Test 8: GET /api/customers/:id - 404 for Missing Customer
    // --------------------------------------------------------------------------
    console.log('\n[8] GET /api/customers/:id - Non-existent ID:');
    const notFoundRes = await request(port, 'GET', '/api/customers/999999');
    assert(notFoundRes.status === 404, 'HTTP 404 for non-existent customer');
    assert(notFoundRes.body.status === 'fail', 'Status is "fail"');
    assert(notFoundRes.body.message.includes('Customer not found'), 'Not found message returned');

    // --------------------------------------------------------------------------
    // Test 9: GET /api/customers/:id - 400 for Invalid ID Format
    // --------------------------------------------------------------------------
    console.log('\n[9] GET /api/customers/:id - Invalid ID Format:');
    const invalidIdRes = await request(port, 'GET', '/api/customers/abc');
    assert(invalidIdRes.status === 400, 'HTTP 400 for non-numeric ID');
    assert(invalidIdRes.body.status === 'fail', 'Status is "fail"');

    // --------------------------------------------------------------------------
    // Test 10: PUT /api/customers/:id - Update Customer Details
    // --------------------------------------------------------------------------
    console.log('\n[10] PUT /api/customers/:id - Update Customer:');
    const updateRes = await request(port, 'PUT', `/api/customers/${createdCustomerId1}`, {
      name: '  Acme Global Admin  ',
      phone: '+1-555-0999',
      address: 'Suite 500, Innovation Tower',
    });

    assert(updateRes.status === 200, 'HTTP 200 OK');
    assert(updateRes.body.data?.name === 'Acme Global Admin', 'Name updated');
    assert(updateRes.body.data?.phone === '+1-555-0999', 'Phone updated');
    assert(updateRes.body.data?.address === 'Suite 500, Innovation Tower', 'Address updated');
    assert(updateRes.body.data?.email === 'admin@crmtest.com', 'Unchanged email preserved');

    // --------------------------------------------------------------------------
    // Test 11: PUT /api/customers/:id - Prevent Modifying System Columns
    // --------------------------------------------------------------------------
    console.log('\n[11] PUT /api/customers/:id - Prevent Forbidden Column Modification:');
    const forbiddenRes = await request(port, 'PUT', `/api/customers/${createdCustomerId1}`, {
      id: 12345,
      name: 'New Name',
    });
    assert(forbiddenRes.status === 400, 'HTTP 400 when attempting to modify id');
    assert(forbiddenRes.body.message.includes('not permitted'), 'Forbidden field message returned');

    // --------------------------------------------------------------------------
    // Test 12: PUT /api/customers/:id - 404 for Non-Existent Customer
    // --------------------------------------------------------------------------
    console.log('\n[12] PUT /api/customers/:id - Non-existent ID:');
    const updateNotFoundRes = await request(port, 'PUT', '/api/customers/999999', {
      name: 'Ghost Customer',
    });
    assert(updateNotFoundRes.status === 404, 'HTTP 404 for updating non-existent customer');

    // --------------------------------------------------------------------------
    // Test 13: GET /api/customers/:id/service-requests - Customer Service History
    // --------------------------------------------------------------------------
    console.log('\n[13] GET /api/customers/:id/service-requests - Customer Service History:');
    
    // Seed dedicated customer with multiple service requests
    const custHistRes = await request(port, 'POST', '/api/customers', {
      name: 'History Test Contact',
      phone: '+1-555-8888',
      organisation: 'History Test Corp [TEST]',
      email: 'history_test@crmtest.com',
    });
    const custHistId = custHistRes.body.data.id;

    // Seed customer with zero requests
    const emptyCustRes = await request(port, 'POST', '/api/customers', {
      name: 'Empty History Contact',
      phone: '+1-555-9999',
      organisation: 'Empty History Corp [TEST]',
      email: 'empty_test@crmtest.com',
    });
    const emptyCustId = emptyCustRes.body.data.id;

    // Insert 4 service requests with various statuses and due dates for custHistId
    const pastDueDate = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const futureDueDate = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    await query(`
      INSERT INTO service_requests (customer_id, title, description, status, priority, due_date)
      VALUES 
        ($1, '[TEST] History Req 1 - Past Pending', 'Pending ticket with past due date', 'Pending', 'High', $2),
        ($1, '[TEST] History Req 2 - Future Pending', 'Pending ticket with future due date', 'Pending', 'Medium', $3),
        ($1, '[TEST] History Req 3 - In Progress', 'In progress ticket', 'In Progress', 'Critical', $3),
        ($1, '[TEST] History Req 4 - Past Completed', 'Completed ticket with past due date', 'Completed', 'Low', $2)
    `, [custHistId, pastDueDate, futureDueDate]);

    // 13.1 Retrieve all requests for valid customer
    const histResAll = await request(port, 'GET', `/api/customers/${custHistId}/service-requests`);
    assert(histResAll.status === 200, 'HTTP 200 OK for valid customer requests');
    assert(histResAll.body.status === 'success', 'Status is "success"');
    assert(histResAll.body.results === 4, 'Returned all 4 customer requests');
    assert(histResAll.body.pagination?.total === 4, 'Total count is 4');
    assert(histResAll.body.pagination?.page === 1, 'Default page is 1');
    assert(histResAll.body.pagination?.limit === 10, 'Default limit is 10');
    assert(histResAll.body.pagination?.totalPages === 1, 'Total pages is 1');

    // Verify all 10 required fields on returned items
    const sampleReq = histResAll.body.data[0];
    const requiredFields = ['id', 'customer_id', 'title', 'description', 'status', 'priority', 'due_date', 'created_at', 'updated_at', 'is_overdue'];
    assert(requiredFields.every((f) => f in sampleReq), 'All 10 required service request fields present');
    assert(histResAll.body.data.every((r) => r.customer_id == custHistId), 'All requests belong to specified customer');
    assert(histResAll.body.data.every((r) => typeof r.is_overdue === 'boolean'), 'is_overdue is a boolean on all requests');

    // 13.2 Verify computed is_overdue values
    const req1 = histResAll.body.data.find((r) => r.title.includes('Past Pending'));
    const req2 = histResAll.body.data.find((r) => r.title.includes('Future Pending'));
    const req3 = histResAll.body.data.find((r) => r.title.includes('In Progress'));
    const req4 = histResAll.body.data.find((r) => r.title.includes('Past Completed'));

    assert(req1?.is_overdue === true, 'Past due date + Pending = is_overdue: true');
    assert(req2?.is_overdue === false, 'Future due date + Pending = is_overdue: false');
    assert(req3?.is_overdue === false, 'Future due date + In Progress = is_overdue: false');
    assert(req4?.is_overdue === false, 'Past due date + Completed = is_overdue: false');

    // 13.3 Customer with zero requests
    const emptyHistRes = await request(port, 'GET', `/api/customers/${emptyCustId}/service-requests`);
    assert(emptyHistRes.status === 200, 'HTTP 200 OK for customer with zero requests');
    assert(emptyHistRes.body.results === 0, 'Results count is 0');
    assert(emptyHistRes.body.pagination?.total === 0, 'Total is 0');
    assert(Array.isArray(emptyHistRes.body.data) && emptyHistRes.body.data.length === 0, 'Data is empty array');

    // 13.4 Nonexistent customer ID (404)
    const notFoundHistRes = await request(port, 'GET', '/api/customers/999999/service-requests');
    assert(notFoundHistRes.status === 404, 'HTTP 404 for nonexistent customer ID');
    assert(notFoundHistRes.body.status === 'fail', 'Status is "fail"');
    assert(notFoundHistRes.body.message.includes('not found'), 'Clear customer not found message');

    // 13.5 Invalid customer ID format (400)
    const invalidHistIdRes = await request(port, 'GET', '/api/customers/invalid-id/service-requests');
    assert(invalidHistIdRes.status === 400, 'HTTP 400 for invalid customer ID parameter');
    assert(invalidHistIdRes.body.status === 'fail', 'Status is "fail"');

    // 13.6 Pagination support
    const paginatedRes1 = await request(port, 'GET', `/api/customers/${custHistId}/service-requests?page=1&limit=2`);
    assert(paginatedRes1.status === 200, 'HTTP 200 for page 1');
    assert(paginatedRes1.body.results === 2, 'Page 1 returned 2 items');
    assert(paginatedRes1.body.pagination?.page === 1, 'Page is 1');
    assert(paginatedRes1.body.pagination?.limit === 2, 'Limit is 2');
    assert(paginatedRes1.body.pagination?.totalPages === 2, 'Total pages is 2');

    const paginatedRes2 = await request(port, 'GET', `/api/customers/${custHistId}/service-requests?page=2&limit=2`);
    assert(paginatedRes2.status === 200, 'HTTP 200 for page 2');
    assert(paginatedRes2.body.results === 2, 'Page 2 returned 2 items');
    assert(paginatedRes2.body.pagination?.page === 2, 'Page is 2');

    // 13.7 Status filters
    const filterPendingRes = await request(port, 'GET', `/api/customers/${custHistId}/service-requests?status=Pending`);
    assert(filterPendingRes.status === 200, 'HTTP 200 for status=Pending');
    assert(filterPendingRes.body.results === 2, 'Returned 2 Pending tickets');
    assert(filterPendingRes.body.data.every((r) => r.status === 'Pending'), 'All returned tickets have status "Pending"');

    const filterInProgressRes = await request(port, 'GET', `/api/customers/${custHistId}/service-requests?status=${encodeURIComponent('In Progress')}`);
    assert(filterInProgressRes.status === 200, 'HTTP 200 for status=In Progress');
    assert(filterInProgressRes.body.results === 1, 'Returned 1 In Progress ticket');
    assert(filterInProgressRes.body.data[0].status === 'In Progress', 'Ticket status is "In Progress"');

    const filterCompletedRes = await request(port, 'GET', `/api/customers/${custHistId}/service-requests?status=Completed`);
    assert(filterCompletedRes.status === 200, 'HTTP 200 for status=Completed');
    assert(filterCompletedRes.body.results === 1, 'Returned 1 Completed ticket');
    assert(filterCompletedRes.body.data[0].status === 'Completed', 'Ticket status is "Completed"');

    // Invalid status filter validation
    const filterInvalidStatusRes = await request(port, 'GET', `/api/customers/${custHistId}/service-requests?status=InvalidStatus`);
    assert(filterInvalidStatusRes.status === 400, 'HTTP 400 for invalid status filter');
    assert(filterInvalidStatusRes.body.status === 'fail', 'Status is "fail" for invalid status enum');

    // Clean up customer history test records
    await query('DELETE FROM service_requests WHERE customer_id = $1', [custHistId]);
    await query('DELETE FROM customers WHERE id IN ($1, $2)', [custHistId, emptyCustId]);

    // --------------------------------------------------------------------------
    // Test 14: DELETE /api/customers/:id - Prevent Deletion When Service Requests Exist
    // --------------------------------------------------------------------------
    console.log('\n[14] DELETE /api/customers/:id - Protected by Foreign Key (ON DELETE RESTRICT):');
    // Insert a dummy service request linking to createdCustomerId1
    const dummyReqRes = await query(
      `INSERT INTO service_requests (customer_id, title, description, status, priority, due_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [createdCustomerId1, '[TEST] Urgent Server Fix', 'Server fan broken', 'Pending', 'High', new Date()]
    );
    const dummyRequestId = dummyReqRes.rows[0].id;

    // Attempt delete
    const restrictedDeleteRes = await request(port, 'DELETE', `/api/customers/${createdCustomerId1}`);
    assert(restrictedDeleteRes.status === 400, 'HTTP 400 Bad Request when customer has linked service requests');
    assert(restrictedDeleteRes.body.status === 'fail', 'Status is "fail"');
    assert(
      restrictedDeleteRes.body.message.includes('still referenced by existing related records'),
      'Clear user-friendly error message returned'
    );

    // Clean up dummy service request
    await query('DELETE FROM service_requests WHERE id = $1', [dummyRequestId]);

    // --------------------------------------------------------------------------
    // Test 15: DELETE /api/customers/:id - Successful Deletion
    // --------------------------------------------------------------------------
    console.log('\n[15] DELETE /api/customers/:id - Successful Deletion:');
    const deleteRes1 = await request(port, 'DELETE', `/api/customers/${createdCustomerId1}`);
    assert(deleteRes1.status === 200, 'HTTP 200 OK on deletion');
    assert(deleteRes1.body.status === 'success', 'Status is "success"');

    const deleteRes2 = await request(port, 'DELETE', `/api/customers/${createdCustomerId2}`);
    assert(deleteRes2.status === 200, 'HTTP 200 OK on deleting second customer');

    // --------------------------------------------------------------------------
    // Test 16: DELETE /api/customers/:id - 404 on Subsequent Deletion
    // --------------------------------------------------------------------------
    console.log('\n[16] DELETE /api/customers/:id - 404 on Already Deleted Customer:');
    const deleteAgainRes = await request(port, 'DELETE', `/api/customers/${createdCustomerId1}`);
    assert(deleteAgainRes.status === 404, 'HTTP 404 for deleted customer');

    // --------------------------------------------------------------------------
    // Test 17: Verify Database Records Actually Changed Correctly
    // --------------------------------------------------------------------------
    console.log('\n[17] Database Verification:');
    const verifyDbRes = await query('SELECT id FROM customers WHERE id IN ($1, $2)', [
      createdCustomerId1,
      createdCustomerId2,
    ]);
    assert(verifyDbRes.rows.length === 0, 'Database confirms test records no longer exist');

  } catch (err) {
    console.error('Fatal customer test error:', err);
    failed++;
  } finally {
    // Clean up test data if any remains
    await query("DELETE FROM service_requests WHERE title LIKE '%[TEST]%'");
    await query("DELETE FROM customers WHERE organisation LIKE '%[TEST]%' OR email LIKE '%@crmtest.com%'");

    await new Promise((resolve) => server.close(resolve));
    console.log(`\n=== Customer Test Summary: ${passed} passed, ${failed} failed ===`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

runCustomerTests();
