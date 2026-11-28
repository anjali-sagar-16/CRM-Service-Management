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

async function runServiceRequestTests() {
  console.log('=== Starting Service Request API Focused Test Suite ===');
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

  let testCustomerId1;
  let testCustomerId2;
  let createdRequestId1;
  let createdRequestId2;

  try {
    // Clean up previous test artifacts if any
    await query("DELETE FROM service_history WHERE activity_note LIKE '%[TEST%' OR activity_note = 'Ticket created'");
    await query("DELETE FROM service_requests WHERE title LIKE '%[TEST%'");
    await query("DELETE FROM customers WHERE organisation LIKE '%[TEST-SR]%'");

    // Seed test customers
    const cust1 = await query(`
      INSERT INTO customers (name, email, phone, organisation)
      VALUES ('Acme Corp Contact', 'acme_sr@crmtest.com', '+1-555-1111', 'Acme Systems [TEST-SR]')
      RETURNING id, name, organisation
    `);
    testCustomerId1 = cust1.rows[0].id;

    const cust2 = await query(`
      INSERT INTO customers (name, email, phone, organisation)
      VALUES ('Zenith Logistics Contact', 'zenith_sr@crmtest.com', '+1-555-2222', 'Zenith Logistics [TEST-SR]')
      RETURNING id, name, organisation
    `);
    testCustomerId2 = cust2.rows[0].id;

    // --------------------------------------------------------------------------
    // Test 1: POST /api/service-requests - Default values & initial history
    // --------------------------------------------------------------------------
    console.log('\n[1] POST /api/service-requests - Create with Defaults:');
    const createRes1 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      title: '  [TEST] High Temperature Alert  ',
      description: '  Main server cooling system reports 85C temperature.  ',
    });

    assert(createRes1.status === 201, 'HTTP 201 Created');
    assert(createRes1.body.status === 'success', 'Status is "success"');
    assert(createRes1.body.data?.title === '[TEST] High Temperature Alert', 'Title trimmed');
    assert(createRes1.body.data?.description === 'Main server cooling system reports 85C temperature.', 'Description trimmed');
    assert(createRes1.body.data?.status === 'Pending', 'Status defaulted to "Pending"');
    assert(createRes1.body.data?.priority === 'Medium', 'Priority defaulted to "Medium"');
    assert(createRes1.body.data?.due_date === null, 'due_date defaults to null');
    assert(createRes1.body.data?.customer_name === 'Acme Corp Contact', 'Customer name included');
    assert(createRes1.body.data?.customer_organisation === 'Acme Systems [TEST-SR]', 'Customer organisation included');
    createdRequestId1 = createRes1.body.data?.id;

    // Verify initial history created in database
    const historyCheck1 = await query(
      'SELECT id, previous_status, new_status, activity_note FROM service_history WHERE service_request_id = $1',
      [createdRequestId1]
    );
    assert(historyCheck1.rows.length === 1, 'Initial service_history record exists');
    assert(historyCheck1.rows[0].previous_status === null, 'previous_status is NULL');
    assert(historyCheck1.rows[0].new_status === 'Pending', 'new_status is "Pending"');
    assert(historyCheck1.rows[0].activity_note === 'Ticket created', 'activity_note is "Ticket created"');

    // --------------------------------------------------------------------------
    // Test 2: POST /api/service-requests - Explicit status, priority, due_date
    // --------------------------------------------------------------------------
    console.log('\n[2] POST /api/service-requests - Explicit Fields:');
    const dueDate = new Date('2026-12-15T18:00:00Z').toISOString();
    const createRes2 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId2,
      title: '[TEST] Emergency Generator Inspection',
      description: 'Annual scheduled load test for emergency backup generators.',
      status: 'In Progress',
      priority: 'Critical',
      due_date: dueDate,
    });

    assert(createRes2.status === 201, 'HTTP 201 Created with explicit fields');
    assert(createRes2.body.data?.status === 'In Progress', 'Status set to "In Progress"');
    assert(createRes2.body.data?.priority === 'Critical', 'Priority set to "Critical"');
    assert(new Date(createRes2.body.data?.due_date).getTime() === new Date(dueDate).getTime(), 'due_date parsed correctly');
    createdRequestId2 = createRes2.body.data?.id;

    // --------------------------------------------------------------------------
    // Test 3: POST /api/service-requests - Validation Failures
    // --------------------------------------------------------------------------
    console.log('\n[3] POST /api/service-requests - Validation Failures:');
    const invalidValRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: 'invalid-id',
      title: '   ',
      description: '',
      status: 'UnknownStatus',
      priority: 'SuperUrgent',
      due_date: 'not-a-valid-date',
    });

    assert(invalidValRes.status === 400, 'HTTP 400 for validation errors');
    assert(invalidValRes.body.status === 'fail', 'Status is "fail"');
    assert(Array.isArray(invalidValRes.body.details), 'details array returned');
    const errorFields = invalidValRes.body.details.map((d) => d.field);
    assert(errorFields.includes('customer_id'), 'customer_id error reported');
    assert(errorFields.includes('title'), 'title error reported');
    assert(errorFields.includes('description'), 'description error reported');
    assert(errorFields.includes('status'), 'status enum error reported');
    assert(errorFields.includes('priority'), 'priority enum error reported');
    assert(errorFields.includes('due_date'), 'due_date format error reported');

    // Test nonexistent customer
    const nonExistentCustomerRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: 999999,
      title: '[TEST] Orphan Ticket',
      description: 'Should fail because customer does not exist.',
    });
    assert(nonExistentCustomerRes.status === 404, 'HTTP 404 when customer_id does not exist');

    // Test forbidden fields
    const forbiddenRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      id: 99,
      title: '[TEST] Forbidden ID',
      description: 'Specifying id should fail.',
    });
    assert(forbiddenRes.status === 400, 'HTTP 400 when attempting to specify id on creation');

    // --------------------------------------------------------------------------
    // Test 4: GET /api/service-requests - List with Pagination & Customer Join
    // --------------------------------------------------------------------------
    console.log('\n[4] GET /api/service-requests - Pagination & Customer Details:');
    const listRes = await request(port, 'GET', '/api/service-requests?page=1&limit=10');
    assert(listRes.status === 200, 'HTTP 200 OK');
    assert(listRes.body.status === 'success', 'Status is "success"');
    assert(listRes.body.pagination?.page === 1, 'Pagination page is 1');
    assert(listRes.body.pagination?.limit === 10, 'Pagination limit is 10');
    assert(listRes.body.pagination?.total >= 2, 'Total reflects created tickets');
    assert(Array.isArray(listRes.body.data), 'Data is array');
    const firstTicket = listRes.body.data[0];
    assert(!!firstTicket.customer_name, 'customer_name included in listing');
    assert(!!firstTicket.customer_organisation, 'customer_organisation included in listing');

    // --------------------------------------------------------------------------
    // Test 5: GET /api/service-requests - Filters & Search
    // --------------------------------------------------------------------------
    console.log('\n[5] GET /api/service-requests - Filters & Search:');
    // Filter by status
    const filterStatusRes = await request(port, 'GET', '/api/service-requests?status=Pending');
    assert(filterStatusRes.body.data.every((r) => r.status === 'Pending'), 'All returned tickets have status "Pending"');

    // Filter by priority
    const filterPriorityRes = await request(port, 'GET', '/api/service-requests?priority=Critical');
    assert(filterPriorityRes.body.data.every((r) => r.priority === 'Critical'), 'All returned tickets have priority "Critical"');

    // Filter by customer_id
    const filterCustRes = await request(port, 'GET', `/api/service-requests?customer_id=${testCustomerId1}`);
    assert(filterCustRes.body.data.every((r) => String(r.customer_id) === String(testCustomerId1)), 'All returned tickets belong to customer 1');

    // Search by title
    const searchTitleRes = await request(port, 'GET', '/api/service-requests?search=Temperature');
    assert(searchTitleRes.body.data.some((r) => r.id === createdRequestId1), 'Found ticket by title search');

    // Search by description
    const searchDescRes = await request(port, 'GET', '/api/service-requests?search=backup%20generators');
    assert(searchDescRes.body.data.some((r) => r.id === createdRequestId2), 'Found ticket by description search');

    // Search by customer name
    const searchCustNameRes = await request(port, 'GET', '/api/service-requests?search=Zenith');
    assert(searchCustNameRes.body.data.some((r) => r.id === createdRequestId2), 'Found ticket by customer name search');

    // --------------------------------------------------------------------------
    // Test 6: GET /api/service-requests/:id - Single Request with Customer Details
    // --------------------------------------------------------------------------
    console.log('\n[6] GET /api/service-requests/:id - Single Request Details:');
    const getOneRes = await request(port, 'GET', `/api/service-requests/${createdRequestId1}`);
    assert(getOneRes.status === 200, 'HTTP 200 OK');
    assert(getOneRes.body.data?.id === createdRequestId1, 'Returned correct ticket ID');
    assert(getOneRes.body.data?.customer_name === 'Acme Corp Contact', 'Customer name joined');
    assert(getOneRes.body.data?.customer_organisation === 'Acme Systems [TEST-SR]', 'Customer organisation joined');

    const getOne404Res = await request(port, 'GET', '/api/service-requests/999999');
    assert(getOne404Res.status === 404, 'HTTP 404 for non-existent service request ID');

    // --------------------------------------------------------------------------
    // Test 7: GET /api/service-requests/:id/history - Chronological Audit History
    // --------------------------------------------------------------------------
    console.log('\n[7] GET /api/service-requests/:id/history - Chronological Audit Trail:');
    const historyRes = await request(port, 'GET', `/api/service-requests/${createdRequestId1}/history`);
    assert(historyRes.status === 200, 'HTTP 200 OK');
    assert(historyRes.body.status === 'success', 'Status is "success"');
    assert(historyRes.body.data?.length >= 1, 'At least 1 history record present');
    assert(historyRes.body.data[0].activity_note === 'Ticket created', 'First entry is creation note');

    const history404Res = await request(port, 'GET', '/api/service-requests/999999/history');
    assert(history404Res.status === 404, 'HTTP 404 for non-existent request history');

    // --------------------------------------------------------------------------
    // Test 8: PUT /api/service-requests/:id - Status Change with History Insertion
    // --------------------------------------------------------------------------
    console.log('\n[8] PUT /api/service-requests/:id - Status Change Transaction:');
    const updateStatusRes = await request(port, 'PUT', `/api/service-requests/${createdRequestId1}`, {
      status: 'In Progress',
      activity_note: 'Technician dispatched to inspection site.',
    });

    assert(updateStatusRes.status === 200, 'HTTP 200 OK on status update');
    assert(updateStatusRes.body.data?.status === 'In Progress', 'Status updated to "In Progress"');

    // Check history was logged
    const historyAfterUpdate = await request(port, 'GET', `/api/service-requests/${createdRequestId1}/history`);
    assert(historyAfterUpdate.body.data?.length === 2, 'History entries count incremented to 2');
    const latestHistory = historyAfterUpdate.body.data[1];
    assert(latestHistory.previous_status === 'Pending', 'previous_status recorded as "Pending"');
    assert(latestHistory.new_status === 'In Progress', 'new_status recorded as "In Progress"');
    assert(latestHistory.activity_note === 'Technician dispatched to inspection site.', 'activity_note recorded');

    // --------------------------------------------------------------------------
    // Test 9: PUT /api/service-requests/:id - Non-Status Update (No History Added)
    // --------------------------------------------------------------------------
    console.log('\n[9] PUT /api/service-requests/:id - Non-Status Field Update:');
    const updateNonStatusRes = await request(port, 'PUT', `/api/service-requests/${createdRequestId1}`, {
      priority: 'Critical',
      title: '[TEST] High Temperature Alert - ESCALATED',
    });

    assert(updateNonStatusRes.status === 200, 'HTTP 200 OK on priority/title update');
    assert(updateNonStatusRes.body.data?.priority === 'Critical', 'Priority updated');
    assert(updateNonStatusRes.body.data?.title === '[TEST] High Temperature Alert - ESCALATED', 'Title updated');

    // Verify history entries count did NOT change
    const historyAfterNonStatus = await request(port, 'GET', `/api/service-requests/${createdRequestId1}/history`);
    assert(historyAfterNonStatus.body.data?.length === 2, 'History count remained 2 (no unnecessary history entry)');

    // --------------------------------------------------------------------------
    // Test 10: PUT /api/service-requests/:id - Forbidden Columns & Empty Body
    // --------------------------------------------------------------------------
    console.log('\n[10] PUT /api/service-requests/:id - Validation & Forbidden Fields:');
    const forbiddenCustomerRes = await request(port, 'PUT', `/api/service-requests/${createdRequestId1}`, {
      customer_id: testCustomerId2,
    });
    assert(forbiddenCustomerRes.status === 400, 'HTTP 400 when attempting to modify customer_id');

    const emptyUpdateRes = await request(port, 'PUT', `/api/service-requests/${createdRequestId1}`, {});
    assert(emptyUpdateRes.status === 400, 'HTTP 400 when no updatable fields provided');

    // --------------------------------------------------------------------------
    // Test 11: DELETE /api/service-requests/:id - Deletion & History Cascade
    // --------------------------------------------------------------------------
    console.log('\n[11] DELETE /api/service-requests/:id - Deletion & Cascade:');
    const deleteRes = await request(port, 'DELETE', `/api/service-requests/${createdRequestId1}`);
    assert(deleteRes.status === 200, 'HTTP 200 OK on deletion');

    // Verify ticket no longer exists
    const checkDeletedRes = await request(port, 'GET', `/api/service-requests/${createdRequestId1}`);
    assert(checkDeletedRes.status === 404, 'HTTP 404 when querying deleted ticket');

    // Verify associated service_history records were cascade-deleted from PostgreSQL
    const historyInDb = await query(
      'SELECT id FROM service_history WHERE service_request_id = $1',
      [createdRequestId1]
    );
    assert(historyInDb.rows.length === 0, 'Database confirms all history records cascade-deleted');

    // Clean up second ticket
    await request(port, 'DELETE', `/api/service-requests/${createdRequestId2}`);

    // Verify 404 on already deleted ticket
    const deleteAgainRes = await request(port, 'DELETE', `/api/service-requests/${createdRequestId1}`);
    assert(deleteAgainRes.status === 404, 'HTTP 404 when deleting non-existent ticket');

    // --------------------------------------------------------------------------
    // Test 12: Transaction Rollback Integrity Verification
    // --------------------------------------------------------------------------
    console.log('\n[12] Transaction Rollback Integrity:');
    let rollbackSuccess = false;
    let candidateRequestId = null;
    const rollbackClient = await pool.connect();
    try {
      await rollbackClient.query('BEGIN');
      const insRes = await rollbackClient.query(`
        INSERT INTO service_requests (customer_id, title, description, status, priority)
        VALUES ($1, '[TEST] Rollback Candidate', 'This should be rolled back.', 'Pending', 'Medium')
        RETURNING id
      `, [testCustomerId1]);
      candidateRequestId = insRes.rows[0].id;

      // Intentionally insert invalid new_status violating check constraint chk_service_history_new_status
      await rollbackClient.query(`
        INSERT INTO service_history (service_request_id, previous_status, new_status, activity_note)
        VALUES ($1, NULL, 'INVALID_STATUS_VALUE', 'Initial note')
      `, [candidateRequestId]);

      await rollbackClient.query('COMMIT');
    } catch (err) {
      await rollbackClient.query('ROLLBACK');
      rollbackSuccess = true;
    } finally {
      rollbackClient.release();
    }

    assert(rollbackSuccess, 'Transaction correctly aborted on child constraint error');
    const rollbackCheck = await query('SELECT id FROM service_requests WHERE id = $1', [candidateRequestId]);
    assert(rollbackCheck.rows.length === 0, 'Database confirms service_request was NOT committed (rolled back cleanly)');

    // --------------------------------------------------------------------------
    // Test 13: Overdue Tracking & Filtering Verification (Phase 7, Task 1)
    // --------------------------------------------------------------------------
    console.log('\n[13] Overdue Tracking & Filtering Verification:');
    const pastDueDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const futureDueDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

    // 1. Past due date + Pending = overdue
    const overdueTicket1 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      title: '[TEST-OVERDUE] Past Pending Ticket',
      description: 'Ticket with past due date and Pending status.',
      status: 'Pending',
      priority: 'High',
      due_date: pastDueDate,
    });
    assert(overdueTicket1.status === 201, 'Created Past + Pending ticket');
    assert(overdueTicket1.body.data?.is_overdue === true, 'Past due date + Pending = overdue (is_overdue: true)');

    // 2. Past due date + In Progress = overdue
    const overdueTicket2 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      title: '[TEST-OVERDUE] Past In Progress Ticket',
      description: 'Ticket with past due date and In Progress status.',
      status: 'In Progress',
      priority: 'Critical',
      due_date: pastDueDate,
    });
    assert(overdueTicket2.status === 201, 'Created Past + In Progress ticket');
    assert(overdueTicket2.body.data?.is_overdue === true, 'Past due date + In Progress = overdue (is_overdue: true)');

    // 3. Past due date + Completed = not overdue
    const notOverdueTicket3 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      title: '[TEST-OVERDUE] Past Completed Ticket',
      description: 'Ticket with past due date but Completed status.',
      status: 'Completed',
      priority: 'Low',
      due_date: pastDueDate,
    });
    assert(notOverdueTicket3.status === 201, 'Created Past + Completed ticket');
    assert(notOverdueTicket3.body.data?.is_overdue === false, 'Past due date + Completed = not overdue (is_overdue: false)');

    // 4. Future due date = not overdue
    const notOverdueTicket4 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      title: '[TEST-OVERDUE] Future Pending Ticket',
      description: 'Ticket with future due date and Pending status.',
      status: 'Pending',
      priority: 'Medium',
      due_date: futureDueDate,
    });
    assert(notOverdueTicket4.status === 201, 'Created Future + Pending ticket');
    assert(notOverdueTicket4.body.data?.is_overdue === false, 'Future due date = not overdue (is_overdue: false)');

    // 5. Null due date = not overdue
    const notOverdueTicket5 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId1,
      title: '[TEST-OVERDUE] Null Due Date Ticket',
      description: 'Ticket without due date and Pending status.',
      status: 'Pending',
      priority: 'Low',
    });
    assert(notOverdueTicket5.status === 201, 'Created Null due date ticket');
    assert(notOverdueTicket5.body.data?.is_overdue === false, 'Null due date = not overdue (is_overdue: false)');

    const t1Id = overdueTicket1.body.data.id;
    const t2Id = overdueTicket2.body.data.id;
    const t3Id = notOverdueTicket3.body.data.id;
    const t4Id = notOverdueTicket4.body.data.id;
    const t5Id = notOverdueTicket5.body.data.id;

    // Single request GET /api/service-requests/:id verification
    const single1 = await request(port, 'GET', `/api/service-requests/${t1Id}`);
    assert(single1.status === 200, 'GET single ticket 1 returned 200');
    assert(single1.body.data.is_overdue === true, 'Single ticket 1 is_overdue === true');

    const single3 = await request(port, 'GET', `/api/service-requests/${t3Id}`);
    assert(single3.status === 200, 'GET single ticket 3 returned 200');
    assert(single3.body.data.is_overdue === false, 'Single ticket 3 (Completed) is_overdue === false');

    const single5 = await request(port, 'GET', `/api/service-requests/${t5Id}`);
    assert(single5.status === 200, 'GET single ticket 5 returned 200');
    assert(single5.body.data.is_overdue === false, 'Single ticket 5 (Null due_date) is_overdue === false');

    // List GET /api/service-requests response structure check
    const listAllRes = await request(port, 'GET', '/api/service-requests?search=TEST-OVERDUE&limit=10');
    assert(listAllRes.status === 200, 'GET list returned 200');
    assert(listAllRes.body.data.length === 5, 'Found all 5 test tickets');
    assert(listAllRes.body.data.every((r) => typeof r.is_overdue === 'boolean'), 'Every returned item has a boolean is_overdue property');

    // Filter overdue=true
    const filterOverdueTrue = await request(port, 'GET', '/api/service-requests?search=TEST-OVERDUE&overdue=true');
    assert(filterOverdueTrue.status === 200, 'GET overdue=true returned 200');
    assert(filterOverdueTrue.body.data.length === 2, 'overdue=true returned exactly 2 tickets');
    assert(filterOverdueTrue.body.data.every((r) => r.is_overdue === true), 'All returned tickets in overdue=true have is_overdue: true');
    const overdueIds = filterOverdueTrue.body.data.map((r) => String(r.id));
    assert(overdueIds.includes(String(t1Id)) && overdueIds.includes(String(t2Id)), 'overdue=true includes tickets 1 and 2');
    assert(!overdueIds.includes(String(t3Id)) && !overdueIds.includes(String(t4Id)) && !overdueIds.includes(String(t5Id)), 'overdue=true excludes non-overdue tickets');

    // Filter overdue=false
    const filterOverdueFalse = await request(port, 'GET', '/api/service-requests?search=TEST-OVERDUE&overdue=false');
    assert(filterOverdueFalse.status === 200, 'GET overdue=false returned 200');
    assert(filterOverdueFalse.body.data.length === 3, 'overdue=false returned exactly 3 tickets');
    assert(filterOverdueFalse.body.data.every((r) => r.is_overdue === false), 'All returned tickets in overdue=false have is_overdue: false');
    const notOverdueIds = filterOverdueFalse.body.data.map((r) => String(r.id));
    assert(notOverdueIds.includes(String(t3Id)) && notOverdueIds.includes(String(t4Id)) && notOverdueIds.includes(String(t5Id)), 'overdue=false includes tickets 3, 4, and 5');
    assert(!notOverdueIds.includes(String(t1Id)) && !notOverdueIds.includes(String(t2Id)), 'overdue=false excludes overdue tickets');

    // Filter overdue with invalid value
    const filterInvalidOverdue = await request(port, 'GET', '/api/service-requests?overdue=invalid-value');
    assert(filterInvalidOverdue.status === 400, 'overdue=invalid returns HTTP 400');
    assert(filterInvalidOverdue.body.status === 'fail', 'Invalid overdue query status is "fail"');

    // Dynamic resolution test: Update Ticket 1 status from Pending to Completed
    const updateToCompleted = await request(port, 'PUT', `/api/service-requests/${t1Id}`, {
      status: 'Completed',
      activity_note: 'Resolved past due ticket',
    });
    assert(updateToCompleted.status === 200, 'Updated overdue ticket to Completed');
    assert(updateToCompleted.body.data.is_overdue === false, 'Updated ticket now dynamically reflects is_overdue: false');

    const verifyDynamicSingle = await request(port, 'GET', `/api/service-requests/${t1Id}`);
    assert(verifyDynamicSingle.body.data.is_overdue === false, 'GET confirms is_overdue is dynamically recomputed in PostgreSQL as false');

    // Clean up overdue test tickets
    await query("DELETE FROM service_history WHERE service_request_id IN ($1, $2, $3, $4, $5)", [t1Id, t2Id, t3Id, t4Id, t5Id]);
    await query("DELETE FROM service_requests WHERE id IN ($1, $2, $3, $4, $5)", [t1Id, t2Id, t3Id, t4Id, t5Id]);

  } catch (err) {
    console.error('Fatal service request test error:', err);
    failed++;
  } finally {
    // Clean up all test artifacts
    if (createdRequestId1) {
      await query('DELETE FROM service_requests WHERE id = $1', [createdRequestId1]);
    }
    if (createdRequestId2) {
      await query('DELETE FROM service_requests WHERE id = $1', [createdRequestId2]);
    }
    await query("DELETE FROM customers WHERE organisation LIKE '%[TEST-SR]%'");

    await new Promise((resolve) => server.close(resolve));
    console.log(`\n=== Service Request Test Summary: ${passed} passed, ${failed} failed ===`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

runServiceRequestTests();
