const mysql = require('mysql2/promise');
const { loadEnvironment, checkConnection } = require('./environment');

let pool;
let config;

async function getConnection() {
  if (!pool) {
    config = loadEnvironment();
    pool = mysql.createPool({ ...config, connectionLimit: 10 });
  }
  const conn = await pool.getConnection();
  try {
    await checkConnection(conn, config);
    return conn;
  } catch (err) {
    conn.destroy();
    throw err;
  }
}

async function query(sql, params) {
  const conn = await getConnection();
  try {
    const [rows] = await conn.query(sql, params);
    return rows;
  } finally {
    conn.release();
  }
}

async function transaction(callback) {
  const conn = await getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function testConnection() {
  await query('SELECT user_id, max_acceptors FROM user JOIN task ON publisher_id = user_id LIMIT 0');
}

async function close() {
  if (pool) await pool.end();
  pool = null;
}

module.exports = { getConnection, query, transaction, testConnection, close };
