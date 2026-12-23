const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT, 10) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'campushub',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
});

/**
 * 获取数据库连接
 */
async function getConnection() {
  return pool.getConnection();
}

/**
 * 执行 SQL 查询
 * @param {string} sql  SQL 语句
 * @param {Array}  params 参数数组
 * @returns {Promise<Array>} 查询结果行
 */
async function query(sql, params) {
  // 使用 pool.query() 而非 pool.execute()，因为 execute() 使用
  // 服务端 prepared statement，对 LIMIT/OFFSET 参数有兼容性问题
  const [rows] = await pool.query(sql, params);
  return rows;
}

/**
 * 在事务中执行多个操作
 * @param {Function} callback 接收 connection 的函数
 * @returns {Promise<any>} callback 的返回值
 */
async function transaction(callback) {
  const conn = await pool.getConnection();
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

/**
 * 测试数据库连接
 */
async function testConnection() {
  try {
    const conn = await pool.getConnection();
    console.log('[DB] MySQL 连接成功');
    conn.release();
    return true;
  } catch (err) {
    console.error('[DB] MySQL 连接失败:', err.message);
    return false;
  }
}

module.exports = { pool, getConnection, query, transaction, testConnection };
