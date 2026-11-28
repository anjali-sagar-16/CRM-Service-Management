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

async function runDashboardTests() {
  console.log('=== Starting Dashboard Metrics API Focused Test Suite ===');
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

  // Start app on dynamic ephemeral port
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;

  let testCust1Id;
  let testCust2Id;
  const createdReqIds = [];

  try {
    // --------------------------------------------------------------------------
    // Initial cleanup of test artifacts
    // --------------------------------------------------------------------------
    await query("DELETE FROM service_history WHERE activity_note LIKE '%[TEST%'");
    await query("DELETE FROM service_requests WHERE title LIKE '%[TEST%'");
    await query("DELETE FROM customers WHERE organisation LIKE '%[TEST%'");

    // --------------------------------------------------------------------------
    // Test 1: GET /api/dashboard/stats - Baseline structure and integer guarantees
    // --------------------------------------------------------------------------
    console.log('\n[1] GET /api/dashboard/stats - Response Structure & Baseline:');
    const baseRes = await request(port, 'GET', '/api/dashboard/stats');

    assert(baseRes.status === 200, 'HTTP 200 OK');
    assert(baseRes.body.status === 'success', 'Status is "success"');
    assert(typeof baseRes.body.data === 'object', 'Data is an object');

    const data = baseRes.body.data;
    assert(typeof data.customers?.total === 'number' && Number.isInteger(data.customers.total), 'customers.total is an integer');
    assert(typeof data.service_requests?.total === 'number' && Number.isInteger(data.service_requests.total), 'service_requests.total is an integer');
    assert(typeof data.service_requests?.overdue === 'number' && Number.isInteger(data.service_requests.overdue), 'service_requests.overdue is an integer');

    // Status breakdown
    const byStatus = data.service_requests?.by_status;
    assert(typeof byStatus === 'object', 'by_status object exists');
    assert(typeof byStatus.Pending === 'number' && Number.isInteger(byStatus.Pending), 'by_status.Pending is an integer >= 0');
    assert(typeof byStatus['In Progress'] === 'number' && Number.isInteger(byStatus['In Progress']), 'by_status["In Progress"] is an integer >= 0');
    assert(typeof byStatus.Completed === 'number' && Number.isInteger(byStatus.Completed), 'by_status.Completed is an integer >= 0');

    // Priority breakdown
    const byPriority = data.service_requests?.by_priority;
    assert(typeof byPriority === 'object', 'by_priority object exists');
    assert(typeof byPriority.Low === 'number' && Number.isInteger(byPriority.Low), 'by_priority.Low is an integer >= 0');
    assert(typeof byPriority.Medium === 'number' && Number.isInteger(byPriority.Medium), 'by_priority.Medium is an integer >= 0');
    assert(typeof byPriority.High === 'number' && Number.isInteger(byPriority.High), 'by_priority.High is an integer >= 0');
    assert(typeof byPriority.Critical === 'number' && Number.isInteger(byPriority.Critical), 'by_priority.Critical is an integer >= 0');

    // Capture baseline metrics
    const baseCustTotal = data.customers.total;
    const baseReqTotal = data.service_requests.total;
    const baseOverdue = data.service_requests.overdue;
    const basePending = byStatus.Pending;
    const baseInProgress = byStatus['In Progress'];
    const baseCompleted = byStatus.Completed;
    const baseLow = byPriority.Low;
    const baseMedium = byPriority.Medium;
    const baseHigh = byPriority.High;
    const baseCritical = byPriority.Critical;

    // --------------------------------------------------------------------------
    // Test 2: Seed Known Customers & Service Requests and Verify Aggregates
    // --------------------------------------------------------------------------
    console.log('\n[2] Seed Data & Verify Exact Aggregation Metrics:');

    // Seed 2 customers
    const c1Res = await query(`
      INSERT INTO customers (name, phone, organisation, email)
      VALUES ('Alpha Cust', '+1-555-1010', 'Alpha Corp [TEST-DB]', 'alpha_db@crmtest.com')
      RETURNING id
    `);
    testCust1Id = c1Res.rows[0].id;

    const c2Res = await query(`
      INSERT INTO customers (name, phone, organisation, email)
      VALUES ('Beta Cust', '+1-555-2020', 'Beta Corp [TEST-DB]', 'beta_db@crmtest.com')
      RETURNING id
    `);
    testCust2Id = c2Res.rows[0].id;

    const pastDate = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const futureDate = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

    // 5 Service Requests:
    // 1. Cust1, Pending, Low, pastDate -> Overdue
    // 2. Cust1, Pending, Medium, futureDate -> Not Overdue
    // 3. Cust2, In Progress, High, pastDate -> Overdue
    // 4. Cust2, In Progress, Critical, null -> Not Overdue
    // 5. Cust2, Completed, Critical, pastDate -> Not Overdue (Completed)
    const reqSeeds = [
      { cid: testCust1Id, title: '[TEST] Metric Req 1', desc: 'Desc 1', status: 'Pending', priority: 'Low', due: pastDate },
      { cid: testCust1Id, title: '[TEST] Metric Req 2', desc: 'Desc 2', status: 'Pending', priority: 'Medium', due: futureDate },
      { cid: testCust2Id, title: '[TEST] Metric Req 3', desc: 'Desc 3', status: 'In Progress', priority: 'High', due: pastDate },
      { cid: testCust2Id, title: '[TEST] Metric Req 4', desc: 'Desc 4', status: 'In Progress', priority: 'Critical', due: null },
      { cid: testCust2Id, title: '[TEST] Metric Req 5', desc: 'Desc 5', status: 'Completed', priority: 'Critical', due: pastDate },
    ];

    for (const r of reqSeeds) {
      const insRes = await query(`
        INSERT INTO service_requests (customer_id, title, description, status, priority, due_date)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `, [r.cid, r.title, r.desc, r.status, r.priority, r.due]);
      createdReqIds.push(insRes.rows[0].id);
    }

    // Call stats API
    const seededStatsRes = await request(port, 'GET', '/api/dashboard/stats');
    assert(seededStatsRes.status === 200, 'HTTP 200 for seeded dashboard stats');

    const seededData = seededStatsRes.body.data;

    // Verify totals
    assert(seededData.customers.total === baseCustTotal + 2, `Total customers is exact (+2, now ${seededData.customers.total})`);
    assert(seededData.service_requests.total === baseReqTotal + 5, `Total service requests is exact (+5, now ${seededData.service_requests.total})`);

    // Verify status breakdown
    assert(seededData.service_requests.by_status.Pending === basePending + 2, `Pending count is exact (+2, now ${seededData.service_requests.by_status.Pending})`);
    assert(seededData.service_requests.by_status['In Progress'] === baseInProgress + 2, `In Progress count is exact (+2, now ${seededData.service_requests.by_status['In Progress']})`);
    assert(seededData.service_requests.by_status.Completed === baseCompleted + 1, `Completed count is exact (+1, now ${seededData.service_requests.by_status.Completed})`);

    // Verify priority breakdown
    assert(seededData.service_requests.by_priority.Low === baseLow + 1, `Low priority count is exact (+1, now ${seededData.service_requests.by_priority.Low})`);
    assert(seededData.service_requests.by_priority.Medium === baseMedium + 1, `Medium priority count is exact (+1, now ${seededData.service_requests.by_priority.Medium})`);
    assert(seededData.service_requests.by_priority.High === baseHigh + 1, `High priority count is exact (+1, now ${seededData.service_requests.by_priority.High})`);
    assert(seededData.service_requests.by_priority.Critical === baseCritical + 2, `Critical priority count is exact (+2, now ${seededData.service_requests.by_priority.Critical})`);

    // Verify overdue count (only Ticket 1 and Ticket 3 are overdue)
    assert(seededData.service_requests.overdue === baseOverdue + 2, `Overdue count is exact (+2, now ${seededData.service_requests.overdue})`);

    // --------------------------------------------------------------------------
    // Test 3: Status Transition Dynamic Recalculation
    // --------------------------------------------------------------------------
    console.log('\n[3] Status Transition Dynamic Recalculation:');
    // Update Req 1 (Past Pending, Low) -> Completed
    const req1Id = createdReqIds[0];
    const updateRes = await request(port, 'PUT', `/api/service-requests/${req1Id}`, {
      status: 'Completed',
      activity_note: 'Completed past due ticket',
    });
    assert(updateRes.status === 200, 'Updated Req 1 to Completed');

    const postUpdateStats = await request(port, 'GET', '/api/dashboard/stats');
    const uData = postUpdateStats.body.data;

    // Total requests should remain constant (+5 from baseline)
    assert(uData.service_requests.total === baseReqTotal + 5, 'Total requests remained constant');
    // Pending should have decremented by 1
    assert(uData.service_requests.by_status.Pending === basePending + 1, 'Pending decremented by 1 after transition');
    // Completed should have incremented by 1
    assert(uData.service_requests.by_status.Completed === baseCompleted + 2, 'Completed incremented by 1 after transition');
    // Overdue should have decremented by 1 (since it is now Completed)
    assert(uData.service_requests.overdue === baseOverdue + 1, 'Overdue decremented by 1 after completing ticket');

    // --------------------------------------------------------------------------
    // Test 4: Deletion Dynamic Recalculation
    // --------------------------------------------------------------------------
    console.log('\n[4] Deletion Dynamic Recalculation:');
    // Delete Req 5 (Cust2, Completed, Critical)
    const req5Id = createdReqIds[4];
    const delRes = await request(port, 'DELETE', `/api/service-requests/${req5Id}`);
    assert(delRes.status === 200, 'Deleted Req 5');

    const postDelStats = await request(port, 'GET', '/api/dashboard/stats');
    const dData = postDelStats.body.data;

    assert(dData.service_requests.total === baseReqTotal + 4, 'Total requests decremented by 1 after deletion');
    assert(dData.service_requests.by_status.Completed === baseCompleted + 1, 'Completed count decremented by 1');
    assert(dData.service_requests.by_priority.Critical === baseCritical + 1, 'Critical priority count decremented by 1');

    // --------------------------------------------------------------------------
    // Test 5: Undefined Dashboard Routes (404 Handling)
    // --------------------------------------------------------------------------
    console.log('\n[5] Undefined Dashboard Route (404 Handling):');
    const notFoundRes = await request(port, 'GET', '/api/dashboard/unknown-metric');
    assert(notFoundRes.status === 404, 'HTTP 404 for undefined dashboard route');
    assert(notFoundRes.body.status === 'error', '404 status is "error"');

  } catch (err) {
    console.error('Fatal dashboard test error:', err);
    failed++;
  } finally {
    // --------------------------------------------------------------------------
    // Clean up all test artifacts
    // --------------------------------------------------------------------------
    if (createdReqIds.length > 0) {
      await query('DELETE FROM service_history WHERE service_request_id = ANY($1)', [createdReqIds]);
      await query('DELETE FROM service_requests WHERE id = ANY($1)', [createdReqIds]);
    }
    if (testCust1Id || testCust2Id) {
      await query('DELETE FROM customers WHERE id IN ($1, $2)', [testCust1Id || 0, testCust2Id || 0]);
    }
    await query("DELETE FROM customers WHERE organisation LIKE '%[TEST%'");

    await new Promise((resolve) => server.close(resolve));
    console.log(`\n=== Dashboard Metrics Test Summary: ${passed} passed, ${failed} failed ===`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

runDashboardTests();
