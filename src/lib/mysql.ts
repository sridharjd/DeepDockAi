
// MySQL configuration for future backend implementation
// Currently using mock database for frontend-only development

const dbConfig = {
  host: import.meta.env.VITE_MYSQL_HOST || 'localhost',
  user: import.meta.env.VITE_MYSQL_USER || 'root',
  password: import.meta.env.VITE_MYSQL_PASSWORD || 'newpass123',
  database: import.meta.env.VITE_MYSQL_DATABASE || 'moldock_pro',
  port: parseInt(import.meta.env.VITE_MYSQL_PORT || '3306'),
  ssl: import.meta.env.VITE_MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
};

console.log('MySQL Config (for future backend use):', {
  host: dbConfig.host,
  user: dbConfig.user,
  database: dbConfig.database,
  port: dbConfig.port,
  ssl: !!dbConfig.ssl
});

// Note: In a frontend application, we cannot directly connect to MySQL
// This would need to be implemented on a backend server
// For now, we'll use the mock database

import { mockDb } from './mockDatabase';

export const db = mockDb;
export { dbConfig };
