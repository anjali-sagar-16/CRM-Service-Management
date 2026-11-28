import pool, { testConnection } from '../src/config/db.js';

async function verify() {
  console.log('[Verify] Testing backend connection to PostgreSQL pool...');
  const conn = await testConnection();
  if (!conn.connected) {
    console.error('[Verify] Connection failed:', conn.error);
    process.exit(1);
  }
  console.log('[Verify] Connected successfully at:', conn.timestamp);

  const client = await pool.connect();
  try {
    const tableRes = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name IN ('customers', 'technicians', 'service_requests', 'service_history')
      ORDER BY table_name;
    `);

    console.log('[Verify] Expected tables check:');
    const expected = ['customers', 'service_history', 'service_requests', 'technicians'];
    const found = tableRes.rows.map(r => r.table_name);
    console.log('  Found:', found);
    const allFound = expected.every(t => found.includes(t));
    console.log('  All 4 tables present:', allFound);

    const indexRes = await client.query(`
      SELECT tablename, indexname 
      FROM pg_indexes 
      WHERE schemaname = 'public'
      ORDER BY tablename, indexname;
    `);
    console.log('[Verify] Indexes registered:');
    indexRes.rows.forEach(r => console.log(`  - ${r.tablename}: ${r.indexname}`));

    const fkRes = await client.query(`
      SELECT
        tc.table_name, 
        kcu.column_name, 
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name,
        rc.delete_rule
      FROM information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
      JOIN information_schema.referential_constraints AS rc
        ON rc.constraint_name = tc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public';
    `);
    console.log('[Verify] Foreign Keys & Deletion Rules:');
    fkRes.rows.forEach(r => {
      console.log(`  - ${r.table_name}.${r.column_name} -> ${r.foreign_table_name}.${r.foreign_column_name} (ON DELETE ${r.delete_rule})`);
    });

  } finally {
    client.release();
    await pool.end();
  }
}

verify();
