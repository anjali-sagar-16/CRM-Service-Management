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

async function runTechnicianTests() {
  console.log('=== Starting Technician API & Assignment Test Suite ===');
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

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;

  let testCustId;
  let tech1Id;
  let tech2Id;
  let createdReqId;

  try {
    // 0. Ensure at least two technicians exist
    const techCheck = await query('SELECT id, name, email FROM technicians ORDER BY id ASC LIMIT 2');
    if (techCheck.rows.length < 2) {
      await query(`
        INSERT INTO technicians (name, email, phone)
        VALUES 
          ('Alex Rivera', 'alex.rivera@crmdesk.internal', '+1-555-0141'),
          ('Sarah Chen', 'sarah.chen@crmdesk.internal', '+1-555-0142')
        ON CONFLICT (email) DO NOTHING
      `);
    }
    const techs = await query('SELECT id, name, email FROM technicians ORDER BY id ASC LIMIT 2');
    tech1Id = techs.rows[0].id;
    tech2Id = techs.rows[1].id;

    // Seed test customer
    await query("DELETE FROM customers WHERE organisation LIKE '%[TECH-TEST]%'");
    const custRes = await query(`
      INSERT INTO customers (name, email, phone, organisation)
      VALUES ('Tech Test Customer', 'techtest@crm.com', '+1-555-9999', 'Tech Test Org [TECH-TEST]')
      RETURNING id
    `);
    testCustId = custRes.rows[0].id;

    // --------------------------------------------------------------------------
    // Test 1: GET /api/technicians
    // --------------------------------------------------------------------------
    console.log('\n[1] GET /api/technicians - List Technicians:');
    const getTechRes = await request(port, 'GET', '/api/technicians');
    assert(getTechRes.status === 200, 'HTTP 200 OK');
    assert(getTechRes.body.status === 'success', 'Status is success');
    assert(Array.isArray(getTechRes.body.data), 'Returns an array of technicians');
    assert(getTechRes.body.data.length >= 2, 'Contains at least 2 technicians');
    assert(getTechRes.body.data[0].id && getTechRes.body.data[0].name, 'Technician contains id and name');

    // --------------------------------------------------------------------------
    // Test 2: POST /api/service-requests with technician_id
    // --------------------------------------------------------------------------
    console.log('\n[2] POST /api/service-requests - Create with Assigned Technician:');
    const createRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustId,
      title: '[TECH-TEST] Server Memory Degradation',
      description: 'DIMM slot failure detected on node 4.',
      technician_id: tech1Id,
    });
    assert(createRes.status === 201, 'HTTP 201 Created');
    assert(Number(createRes.body.data?.technician_id) === Number(tech1Id), 'technician_id set correctly');
    assert(createRes.body.data?.technician_name === techs.rows[0].name, 'technician_name included');
    assert(createRes.body.data?.technician_email === techs.rows[0].email, 'technician_email included');
    createdReqId = createRes.body.data?.id;

    // --------------------------------------------------------------------------
    // Test 3: POST /api/service-requests with invalid/nonexistent technician_id
    // --------------------------------------------------------------------------
    console.log('\n[3] POST /api/service-requests - Invalid Technician:');
    const invalidTechRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustId,
      title: '[TECH-TEST] Invalid Tech Test',
      description: 'Attempt with non-existent technician ID.',
      technician_id: 999999,
    });
    assert(invalidTechRes.status === 404, 'HTTP 404 for non-existent technician');

    const malformedTechRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustId,
      title: '[TECH-TEST] Malformed Tech Test',
      description: 'Attempt with negative technician ID.',
      technician_id: -5,
    });
    assert(malformedTechRes.status === 400, 'HTTP 400 for invalid technician format');

    // --------------------------------------------------------------------------
    // Test 4: POST /api/service-requests without technician_id (defaults to null)
    // --------------------------------------------------------------------------
    console.log('\n[4] POST /api/service-requests - Unassigned Ticket:');
    const unassignedRes = await request(port, 'POST', '/api/service-requests', {
      customer_id: testCustId,
      title: '[TECH-TEST] Unassigned Ticket Test',
      description: 'Ticket created without technician assignment.',
    });
    assert(unassignedRes.status === 201, 'HTTP 201 Created');
    assert(unassignedRes.body.data?.technician_id === null, 'technician_id is null');
    assert(unassignedRes.body.data?.technician_name === null, 'technician_name is null');
    const unassignedReqId = unassignedRes.body.data?.id;

    // --------------------------------------------------------------------------
    // Test 5: PUT /api/service-requests/:id - Assign Technician to Unassigned Ticket
    // --------------------------------------------------------------------------
    console.log('\n[5] PUT /api/service-requests/:id - Assign Technician:');
    const assignRes = await request(port, 'PUT', `/api/service-requests/${unassignedReqId}`, {
      technician_id: tech1Id,
    });
    assert(assignRes.status === 200, 'HTTP 200 OK');
    assert(Number(assignRes.body.data?.technician_id) === Number(tech1Id), 'technician_id updated');
    assert(assignRes.body.data?.technician_name === techs.rows[0].name, 'technician_name joined');

    // Verify history audit record
    const historyCheck1 = await query(
      'SELECT id, previous_status, new_status, activity_note FROM service_history WHERE service_request_id = $1 ORDER BY id DESC LIMIT 1',
      [unassignedReqId]
    );
    assert(historyCheck1.rows[0]?.activity_note.includes(`Assigned to technician ${techs.rows[0].name}`), 'Audit history logged assignment note');

    // --------------------------------------------------------------------------
    // Test 6: PUT /api/service-requests/:id - Reassign Technician
    // --------------------------------------------------------------------------
    console.log('\n[6] PUT /api/service-requests/:id - Reassign Technician:');
    const reassignRes = await request(port, 'PUT', `/api/service-requests/${unassignedReqId}`, {
      technician_id: tech2Id,
    });
    assert(reassignRes.status === 200, 'HTTP 200 OK');
    assert(Number(reassignRes.body.data?.technician_id) === Number(tech2Id), 'technician_id reassigned');
    assert(reassignRes.body.data?.technician_name === techs.rows[1].name, 'new technician_name joined');

    // --------------------------------------------------------------------------
    // Test 7: PUT /api/service-requests/:id - Unassign Technician (set to null)
    // --------------------------------------------------------------------------
    console.log('\n[7] PUT /api/service-requests/:id - Unassign Technician:');
    const unassignUpdateRes = await request(port, 'PUT', `/api/service-requests/${unassignedReqId}`, {
      technician_id: null,
    });
    assert(unassignUpdateRes.status === 200, 'HTTP 200 OK on unassignment');
    assert(unassignUpdateRes.body.data?.technician_id === null, 'technician_id is now null');
    assert(unassignUpdateRes.body.data?.technician_name === null, 'technician_name is now null');

    const historyCheck2 = await query(
      'SELECT id, activity_note FROM service_history WHERE service_request_id = $1 ORDER BY id DESC LIMIT 1',
      [unassignedReqId]
    );
    assert(historyCheck2.rows[0]?.activity_note.includes('Technician unassigned'), 'Audit history logged unassigned note');

    // --------------------------------------------------------------------------
    // Test 8: Filter /api/service-requests by technician_id
    // --------------------------------------------------------------------------
    console.log('\n[8] GET /api/service-requests - Filter by technician_id:');
    const filterTech1 = await request(port, 'GET', `/api/service-requests?technician_id=${tech1Id}`);
    assert(filterTech1.status === 200, 'HTTP 200 OK');
    assert(filterTech1.body.data.every(r => Number(r.technician_id) === Number(tech1Id)), 'All filtered tickets belong to technician 1');

    const filterUnassigned = await request(port, 'GET', '/api/service-requests?technician_id=unassigned');
    assert(filterUnassigned.status === 200, 'HTTP 200 OK');
    assert(filterUnassigned.body.data.every(r => r.technician_id === null), 'All filtered tickets are unassigned');

    // Clean up test data
    await query("DELETE FROM service_history WHERE service_request_id IN (SELECT id FROM service_requests WHERE title LIKE '%[TECH-TEST]%')");
    await query("DELETE FROM service_requests WHERE title LIKE '%[TECH-TEST]%'");
    await query("DELETE FROM customers WHERE organisation LIKE '%[TECH-TEST]%'");

  } catch (err) {
    console.error('Unexpected error in test suite:', err);
    failed++;
  } finally {
    server.close();
    await pool.end();
  }

  console.log(`\nTechnician API Test Results: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runTechnicianTests();
