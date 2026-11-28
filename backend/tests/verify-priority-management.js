import http from 'http';
import app from '../src/app.js';
import pool, { query } from '../src/config/db.js';
import { calculatePriority, PRIORITY_MATRIX } from '../src/utils/priorityCalculator.js';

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

async function runPriorityManagementTests() {
  console.log('=== Starting Advanced Priority Management Test Suite ===');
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

  // --------------------------------------------------------------------------
  // Test 1: Matrix Unit Validation - All 9 Combinations
  // --------------------------------------------------------------------------
  console.log('\n[1] Priority Calculation Matrix - All 9 Combinations:');
  const expectedMatrix = [
    { impact: 'High', urgency: 'High', expected: 'Critical' },
    { impact: 'High', urgency: 'Medium', expected: 'High' },
    { impact: 'High', urgency: 'Low', expected: 'Medium' },
    { impact: 'Medium', urgency: 'High', expected: 'High' },
    { impact: 'Medium', urgency: 'Medium', expected: 'Medium' },
    { impact: 'Medium', urgency: 'Low', expected: 'Low' },
    { impact: 'Low', urgency: 'High', expected: 'Medium' },
    { impact: 'Low', urgency: 'Medium', expected: 'Low' },
    { impact: 'Low', urgency: 'Low', expected: 'Low' },
  ];

  for (const combo of expectedMatrix) {
    const calculated = calculatePriority(combo.impact, combo.urgency);
    assert(
      calculated === combo.expected,
      `${combo.impact} Impact + ${combo.urgency} Urgency => ${combo.expected} (got: ${calculated})`
    );
  }

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;

  let testCustomerId;
  let testTechId;

  try {
    // 0. Seed test customer and technician
    await query("DELETE FROM customers WHERE organisation LIKE '%[PRIO-TEST]%'");
    const custRes = await query(`
      INSERT INTO customers (name, email, phone, organisation)
      VALUES ('Matrix Test Contact', 'matrix@crmtest.com', '+1-555-4321', 'Matrix Corp [PRIO-TEST]')
      RETURNING id
    `);
    testCustomerId = custRes.rows[0].id;

    const techRes = await query('SELECT id, name FROM technicians LIMIT 1');
    testTechId = techRes.rows[0]?.id;

    // --------------------------------------------------------------------------
    // Test 2: POST /api/service-requests - Create with Impact & Urgency
    // --------------------------------------------------------------------------
    console.log('\n[2] POST /api/service-requests - Automatic Priority on Creation:');
    const createRes1 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId,
      title: '[PRIO-TEST] Datacenter Power Grid Trip',
      description: 'Main incoming feed tripped; redundant UPS engaged.',
      impact: 'High',
      urgency: 'High',
    });

    assert(createRes1.status === 201, 'HTTP 201 Created');
    assert(createRes1.body.data?.impact === 'High', 'Impact stored as High');
    assert(createRes1.body.data?.urgency === 'High', 'Urgency stored as High');
    assert(createRes1.body.data?.priority === 'Critical', 'Priority automatically calculated as Critical');
    const ticketId1 = createRes1.body.data?.id;

    // --------------------------------------------------------------------------
    // Test 3: POST /api/service-requests - Disallow Manual Priority Override
    // --------------------------------------------------------------------------
    console.log('\n[3] POST /api/service-requests - Overrides Conflicting Manual Priority:');
    const createRes2 = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId,
      title: '[PRIO-TEST] Conflicting Priority Test',
      description: 'Payload submits Low priority, but High Impact and Medium Urgency.',
      impact: 'High',
      urgency: 'Medium',
      priority: 'Low', // conflicting input
    });

    assert(createRes2.status === 201, 'HTTP 201 Created');
    assert(createRes2.body.data?.impact === 'High', 'Impact stored as High');
    assert(createRes2.body.data?.urgency === 'Medium', 'Urgency stored as Medium');
    assert(
      createRes2.body.data?.priority === 'High',
      'Conflicting "Low" priority overridden by calculated "High" priority'
    );
    const ticketId2 = createRes2.body.data?.id;

    // --------------------------------------------------------------------------
    // Test 4: POST /api/service-requests - Legacy Compatibility
    // --------------------------------------------------------------------------
    console.log('\n[4] POST /api/service-requests - Legacy Compatibility:');
    const legacyRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId,
      title: '[PRIO-TEST] Legacy Priority Submission',
      description: 'Older client sending only priority=Critical without impact/urgency.',
      priority: 'Critical',
    });

    assert(legacyRes.status === 201, 'HTTP 201 Created');
    assert(legacyRes.body.data?.priority === 'Critical', 'Priority set to Critical');
    assert(legacyRes.body.data?.impact === 'High', 'Inferred impact as High');
    assert(legacyRes.body.data?.urgency === 'High', 'Inferred urgency as High');

    // Default when no priority, impact, or urgency given
    const defaultRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId,
      title: '[PRIO-TEST] Default Parameters Ticket',
      description: 'No priority or matrix fields supplied.',
    });
    assert(defaultRes.status === 201, 'HTTP 201 Created');
    assert(defaultRes.body.data?.impact === 'Medium', 'Default impact is Medium');
    assert(defaultRes.body.data?.urgency === 'Medium', 'Default urgency is Medium');
    assert(defaultRes.body.data?.priority === 'Medium', 'Default priority is Medium');
    const ticketIdDefault = defaultRes.body.data?.id;

    // --------------------------------------------------------------------------
    // Test 5: PUT /api/service-requests/:id - Update Impact & Urgency + Recalculate
    // --------------------------------------------------------------------------
    console.log('\n[5] PUT /api/service-requests/:id - Recalculate Priority & History:');
    const updateRes1 = await request(port, 'PUT', `/api/service-requests/${ticketIdDefault}`, {
      impact: 'Low',
      urgency: 'Low',
    });

    assert(updateRes1.status === 200, 'HTTP 200 OK on update');
    assert(updateRes1.body.data?.impact === 'Low', 'Impact updated to Low');
    assert(updateRes1.body.data?.urgency === 'Low', 'Urgency updated to Low');
    assert(updateRes1.body.data?.priority === 'Low', 'Priority recalculated to Low');

    // Verify history audit record
    const historyRes1 = await request(port, 'GET', `/api/service-requests/${ticketIdDefault}/history`);
    assert(historyRes1.body.data?.length >= 2, 'History audit entry created');
    const latestHistory1 = historyRes1.body.data[historyRes1.body.data.length - 1];
    assert(
      latestHistory1.activity_note.includes('Priority recalculated to Low'),
      'History audit note records priority recalculation'
    );

    // --------------------------------------------------------------------------
    // Test 6: PUT /api/service-requests/:id - Partial Update (Only Urgency)
    // --------------------------------------------------------------------------
    console.log('\n[6] PUT /api/service-requests/:id - Partial Urgency Update:');
    // Currently impact is Low, urgency is Low => Low. Now update urgency to High => Low Impact + High Urgency = Medium Priority.
    const updateRes2 = await request(port, 'PUT', `/api/service-requests/${ticketIdDefault}`, {
      urgency: 'High',
    });

    assert(updateRes2.status === 200, 'HTTP 200 OK on partial update');
    assert(updateRes2.body.data?.impact === 'Low', 'Impact retained as Low');
    assert(updateRes2.body.data?.urgency === 'High', 'Urgency updated to High');
    assert(updateRes2.body.data?.priority === 'Medium', 'Priority recalculated from Low+High to Medium');

    // --------------------------------------------------------------------------
    // Test 7: GET /api/service-requests - Filter by Impact and Urgency
    // --------------------------------------------------------------------------
    console.log('\n[7] GET /api/service-requests - Filter by Impact & Urgency:');
    const filterImpactRes = await request(port, 'GET', '/api/service-requests?impact=High');
    assert(filterImpactRes.status === 200, 'HTTP 200 OK');
    assert(
      filterImpactRes.body.data.every((r) => r.impact === 'High'),
      'All returned tickets in impact=High filter have impact: High'
    );

    const filterUrgencyRes = await request(port, 'GET', '/api/service-requests?urgency=High');
    assert(filterUrgencyRes.status === 200, 'HTTP 200 OK');
    assert(
      filterUrgencyRes.body.data.every((r) => r.urgency === 'High'),
      'All returned tickets in urgency=High filter have urgency: High'
    );

    // Combined filter
    const filterCombined = await request(port, 'GET', '/api/service-requests?impact=High&urgency=High');
    assert(filterCombined.status === 200, 'HTTP 200 OK');
    assert(
      filterCombined.body.data.every((r) => r.impact === 'High' && r.urgency === 'High'),
      'Combined impact=High&urgency=High returns only matching tickets'
    );

    // --------------------------------------------------------------------------
    // Test 8: Validation Failures for Impact and Urgency
    // --------------------------------------------------------------------------
    console.log('\n[8] Validation Failures:');
    const invalidImpactRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId,
      title: '[PRIO-TEST] Invalid Impact',
      description: 'Testing invalid impact level',
      impact: 'Extreme',
    });
    assert(invalidImpactRes.status === 400, 'HTTP 400 for invalid impact value "Extreme"');

    const invalidUrgencyRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustomerId,
      title: '[PRIO-TEST] Invalid Urgency',
      description: 'Testing invalid urgency level',
      urgency: 'Yesterday',
    });
    assert(invalidUrgencyRes.status === 400, 'HTTP 400 for invalid urgency value "Yesterday"');

    // --------------------------------------------------------------------------
    // Test 9: GET /api/dashboard/stats - Critical & High Metrics
    // --------------------------------------------------------------------------
    console.log('\n[9] GET /api/dashboard/stats - Critical and High Counts:');
    const dashRes = await request(port, 'GET', '/api/dashboard/stats');
    assert(dashRes.status === 200, 'HTTP 200 OK for dashboard stats');
    assert(
      typeof dashRes.body.data?.service_requests?.critical === 'number',
      'service_requests.critical is a number'
    );
    assert(
      typeof dashRes.body.data?.service_requests?.high === 'number',
      'service_requests.high is a number'
    );
    assert(
      typeof dashRes.body.data?.critical_priority_requests === 'number',
      'critical_priority_requests is present at top level'
    );
    assert(
      typeof dashRes.body.data?.high_priority_requests === 'number',
      'high_priority_requests is present at top level'
    );

    // --------------------------------------------------------------------------
    // Test 10: Technician Assignment with Impact & Urgency (No Regression)
    // --------------------------------------------------------------------------
    console.log('\n[10] Technician Assignment Compatibility:');
    if (testTechId) {
      const techTicketRes = await request(port, 'POST', '/api/service-requests', {
        customer_id: testCustomerId,
        title: '[PRIO-TEST] High Priority Dispatch to Technician',
        description: 'Verify technician assignment works alongside impact and urgency.',
        impact: 'High',
        urgency: 'Medium',
        technician_id: testTechId,
      });
      assert(techTicketRes.status === 201, 'HTTP 201 Created with technician and matrix fields');
      assert(techTicketRes.body.data?.priority === 'High', 'Priority correctly computed as High');
      assert(Number(techTicketRes.body.data?.technician_id) === Number(testTechId), 'technician_id preserved');
      assert(Boolean(techTicketRes.body.data?.technician_name), 'technician_name joined properly');
    }

    // Clean up test data
    await query("DELETE FROM service_history WHERE service_request_id IN (SELECT id FROM service_requests WHERE title LIKE '%[PRIO-TEST]%')");
    await query("DELETE FROM service_requests WHERE title LIKE '%[PRIO-TEST]%'");
    await query("DELETE FROM customers WHERE organisation LIKE '%[PRIO-TEST]%'");

  } catch (err) {
    console.error('Unexpected error in priority test suite:', err);
    failed++;
  } finally {
    server.close();
    await pool.end();
  }

  console.log(`\nPriority Management Test Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPriorityManagementTests();
