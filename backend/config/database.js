const mysql = require('mysql2/promise');
require('dotenv').config();

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'newpass123',
  database: process.env.DB_NAME || 'moldock_pro',
  waitForConnections: true,
  connectionLimit: 50,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
};

let pool = null;

const createPool = () => {
  if (pool) {
    try {
      pool.end();
    } catch (error) {
      console.error('Error closing existing pool:', error);
    }
  }
  pool = mysql.createPool(dbConfig);
  return pool;
};

// Test database connection
const testConnection = async () => {
  try {
    if (!pool) {
      pool = createPool();
    }
    const connection = await pool.getConnection();
    console.log('✅ Database connected successfully');
    connection.release();
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    // Try to recreate the pool
    pool = createPool();
    throw error;
  }
};

// Handle pool errors
const handlePoolError = (error) => {
  console.error('Database pool error:', error);
  if (error.code === 'PROTOCOL_CONNECTION_LOST' || 
      error.code === 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR' ||
      error.code === 'PROTOCOL_ENQUEUE_AFTER_QUIT') {
    console.log('Attempting to reconnect to database...');
    pool = createPool();
  }
};

// Initialize pool
pool = createPool();
pool.on('error', handlePoolError);

// Call testConnection when the module is loaded
testConnection();

module.exports = { pool, testConnection };