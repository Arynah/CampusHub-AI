/**
 * Jest 自动 Mock —— db.js
 * 测试中只需在文件顶部写 jest.mock('../config/db') + require mockHelper
 */

// 共享状态（被 tests/setup.js 的 helper 操控）
let mockPool = {
  execute: jest.fn(),
  getConnection: jest.fn(),
};

function resetMockPool() {
  mockPool = {
    execute: jest.fn(),
    getConnection: jest.fn(),
  };
}

function getMockPool() {
  return mockPool;
}

const pool = {
  get execute() { return mockPool.execute; },
  get getConnection() { return mockPool.getConnection; },
};

async function query(...args) {
  const [rows] = await mockPool.execute(...args);
  return rows;
}

async function getConnection() {
  return mockPool.getConnection();
}

async function transaction(callback) {
  const conn = {
    execute: mockPool.execute,
    beginTransaction: jest.fn().mockResolvedValue(),
    commit: jest.fn().mockResolvedValue(),
    rollback: jest.fn().mockResolvedValue(),
    release: jest.fn(),
  };
  return callback(conn);
}

module.exports = {
  pool,
  query,
  getConnection,
  transaction,
  testConnection: jest.fn().mockResolvedValue(true),
  // 暴露给测试使用
  _reset: resetMockPool,
  _getPool: getMockPool,
};
