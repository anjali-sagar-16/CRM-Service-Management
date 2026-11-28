import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

// Prepare connection config using environment variables
// Never hardcode database credentials
const poolConfig = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT, 10) || 5433,
      database: process.env.DB_NAME || 'crm_service_db',
      user: process.env.DB_USER || 'crm_user',
      password: process.env.DB_PASSWORD || '',
    };

const pool = new Pool(poolConfig);

// Handle idle client errors without crashing the server
pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err.message);
});

/**
 * Execute a query with parameterized values
 * @param {string} text - SQL query string
 * @param {Array} [params] - Query parameters
 */
export const query = (text, params) => pool.query(text, params);

/**
 * Verify connectivity to the database
 * Returns connection state without throwing an uncaught exception
 */
export const testConnection = async () => {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    client.release();
    return { connected: true, timestamp: result.rows[0].now };
  } catch (error) {
    return { connected: false, error: error.message };
  }
};

export default pool;
