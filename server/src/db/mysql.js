import mysql from 'mysql2/promise';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getPoolConfig(includeDatabase = true) {
  if (config.databaseUrl) {
    return {
      uri: config.databaseUrl,
      waitForConnections: true,
      connectionLimit: config.db.connectionLimit,
      queueLimit: 0,
      timezone: 'Z',
      multipleStatements: true,
    };
  }
  const cfg = {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    waitForConnections: true,
    connectionLimit: config.db.connectionLimit,
    queueLimit: 0,
    timezone: 'Z',
    multipleStatements: true,
  };
  if (includeDatabase) cfg.database = config.db.database;
  return cfg;
}

/**
 * Ensures the MySQL database and tables exist using server/sql/schema.sql.
 */
export async function createMySqlPool() {
  // First connect without database name (if not using URI) to ensure database exists
  if (!config.databaseUrl) {
    const bootstrapConn = await mysql.createConnection({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      multipleStatements: true,
    });
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await bootstrapConn.end();
  }

  const pool = mysql.createPool(getPoolConfig(true));
  const schemaPath = path.resolve(__dirname, '../../sql/schema.sql');
  const rawSql = await fs.readFile(schemaPath, 'utf8');

  // Execute table DDL statements (skip CREATE DATABASE / USE when using custom DB_NAME or URI)
  const sanitizedSql = rawSql
    .replace(/CREATE\s+DATABASE[\s\S]*?;/gi, '')
    .replace(/USE\s+`?\w+`?\s*;/gi, '');

  await pool.query(sanitizedSql);
  return pool;
}
