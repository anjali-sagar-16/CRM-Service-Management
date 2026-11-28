import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pool, { testConnection } from '../src/config/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function initDatabase() {
  console.log('[DB-Init] Testing connection to CRM database...');
  const connectionState = await testConnection();
  if (!connectionState.connected) {
    console.error('[DB-Init] Connection failed:', connectionState.error);
    process.exit(1);
  }
  console.log('[DB-Init] Successfully connected to PostgreSQL at:', connectionState.timestamp);

  const schemaPath = path.join(__dirname, 'schema.sql');
  console.log(`[DB-Init] Reading schema file from: ${schemaPath}`);
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  console.log('[DB-Init] Executing schema.sql on crm_service_db...');
  const client = await pool.connect();
  try {
    await client.query(schemaSql);
    console.log('[DB-Init] Schema executed successfully.');

    // Query list of tables in public schema
    const tablesRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    console.log('[DB-Init] Verified tables in CRM database:');
    tablesRes.rows.forEach((row) => console.log(`  - ${row.table_name}`));
  } catch (err) {
    console.error('[DB-Init] Error executing schema:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

initDatabase();
