import http from 'http';
import express from 'express';
import app from '../src/app.js';
import AppError from '../src/utils/AppError.js';
import asyncHandler from '../src/utils/asyncHandler.js';
import errorHandler from '../src/middlewares/errorHandler.js';
import validate from '../src/middlewares/validate.js';

// Helper to make HTTP requests to a specific port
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

async function runTests() {
  console.log('--- Starting Backend Foundation Verification Tests ---');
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

  // 1. Test real main application endpoints (Health check and 404 handler)
  const mainServer = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const mainPort = mainServer.address().port;

  try {
    console.log(`\n[Suite 1] Main App Health Check Endpoint (Live DB Check on port ${mainPort}):`);
    const healthRes = await request(mainPort, 'GET', '/api/health');
    assert(healthRes.status === 200, 'GET /api/health returns HTTP 200');
    assert(healthRes.body.status === 'ok', 'Health status is "ok"');
    assert(healthRes.body.database?.status === 'connected', 'Database status is "connected"');
    assert(!!healthRes.body.database?.serverTime, 'Database serverTime is present in response');

    console.log('\n[Suite 2] Main App 404 Undefined Route Handling:');
    const notFoundRes = await request(mainPort, 'GET', '/api/non-existent-route');
    assert(notFoundRes.status === 404, 'Undefined route returns HTTP 404');
    assert(notFoundRes.body.status === 'error', '404 status field is "error"');
    assert(notFoundRes.body.message.includes('Cannot GET'), '404 message contains method and path');
  } finally {
    await new Promise((resolve) => mainServer.close(resolve));
  }

  // 2. Test ErrorHandler and Validate middlewares on a test harness app
  const testApp = express();
  testApp.use(express.json());

  testApp.get('/test/app-error', asyncHandler(async () => {
    throw new AppError('Custom operational message', 400, [{ field: 'test', message: 'invalid' }]);
  }));

  testApp.get('/test/async-throw', asyncHandler(async () => {
    throw new Error('Unexpected database failure or internal bug');
  }));

  testApp.get('/test/pg-unique', asyncHandler(async () => {
    const pgErr = new Error('duplicate key value violates unique constraint');
    pgErr.code = '23505';
    pgErr.detail = 'Key (email)=(test@example.com) already exists.';
    throw pgErr;
  }));

  testApp.get('/test/pg-fk', asyncHandler(async () => {
    const pgErr = new Error('foreign key violation');
    pgErr.code = '23503';
    pgErr.detail = 'Key (id)=(999) is still referenced from table "service_requests".';
    throw pgErr;
  }));

  testApp.get('/test/pg-check', asyncHandler(async () => {
    const pgErr = new Error('check constraint violation');
    pgErr.code = '23514';
    pgErr.constraint = 'chk_service_requests_status';
    throw pgErr;
  }));

  const testSchema = {
    body: {
      name: { required: true, type: 'string', minLength: 2 },
      email: { type: 'string', pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'Invalid email format' },
      role: { enum: ['admin', 'technician', 'viewer'] },
    },
  };

  testApp.post('/test/validate', validate(testSchema), (req, res) => {
    res.status(200).json({ status: 'success', data: req.body });
  });

  // Attach centralized error handler to test app
  testApp.use(errorHandler);

  const testServer = await new Promise((resolve) => {
    const s = testApp.listen(0, () => resolve(s));
  });
  const testPort = testServer.address().port;

  try {
    console.log(`\n[Suite 3] AppError Operational Error Handling (port ${testPort}):`);
    const appErrRes = await request(testPort, 'GET', '/test/app-error');
    assert(appErrRes.status === 400, 'AppError returns configured HTTP 400');
    assert(appErrRes.body.status === 'fail', 'AppError 4xx status is "fail"');
    assert(appErrRes.body.message === 'Custom operational message', 'AppError preserves message');
    assert(Array.isArray(appErrRes.body.details), 'AppError includes details array');

    console.log('\n[Suite 4] asyncHandler & Generic 500 Error Handling:');
    const asyncErrRes = await request(testPort, 'GET', '/test/async-throw');
    assert(asyncErrRes.status === 500, 'Uncaught async error caught and returns HTTP 500');
    assert(asyncErrRes.body.status === 'error', '500 status field is "error"');

    console.log('\n[Suite 5] PostgreSQL Error Mapping:');
    const pgUniqueRes = await request(testPort, 'GET', '/test/pg-unique');
    assert(pgUniqueRes.status === 409, 'PG 23505 mapped to HTTP 409 Conflict');
    assert(pgUniqueRes.body.message.includes('already exists'), 'Unique violation message formatted cleanly');

    const pgFkRes = await request(testPort, 'GET', '/test/pg-fk');
    assert(pgFkRes.status === 400, 'PG 23503 mapped to HTTP 400 Bad Request');
    assert(pgFkRes.body.message.includes('still referenced'), 'FK violation message clarifies referenced records');

    const pgCheckRes = await request(testPort, 'GET', '/test/pg-check');
    assert(pgCheckRes.status === 400, 'PG 23514 mapped to HTTP 400 Bad Request');
    assert(pgCheckRes.body.message.includes('chk_service_requests_status'), 'Check violation mentions constraint');

    console.log('\n[Suite 6] Request Validation Middleware:');
    const invalidValRes = await request(testPort, 'POST', '/test/validate', {
      name: '',
      email: 'not-an-email',
      role: 'superadmin',
    });
    assert(invalidValRes.status === 400, 'Validation failure returns HTTP 400');
    assert(invalidValRes.body.status === 'fail', 'Validation error status is "fail"');
    assert(invalidValRes.body.details?.length === 3, 'All 3 validation field errors captured');

    const validValRes = await request(testPort, 'POST', '/test/validate', {
      name: 'Valid Name',
      email: 'test@example.com',
      role: 'technician',
    });
    assert(validValRes.status === 200, 'Valid payload passes validation and returns HTTP 200');
    assert(validValRes.body.data?.name === 'Valid Name', 'Payload delivered to route handler');

  } catch (err) {
    console.error('Fatal test runner error:', err);
    failed++;
  } finally {
    await new Promise((resolve) => testServer.close(resolve));
    console.log(`\n--- Test Summary: ${passed} passed, ${failed} failed ---`);
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
