
import mysql from 'mysql2/promise';

const dbConfig = {
  host: import.meta.env.VITE_MYSQL_HOST || 'localhost',
  user: import.meta.env.VITE_MYSQL_USER || 'root',
  password: import.meta.env.VITE_MYSQL_PASSWORD || '',
  database: import.meta.env.VITE_MYSQL_DATABASE || 'moldock_pro',
  port: parseInt(import.meta.env.VITE_MYSQL_PORT || '3306'),
  ssl: import.meta.env.VITE_MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
};

if (!dbConfig.host || !dbConfig.user || !dbConfig.database) {
  throw new Error('Missing MySQL environment variables');
}

export const pool = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

export const db = pool;
