/**
 * 测试辅助工具
 *
 * 用法：在每个测试文件顶部：
 *   jest.mock('../../src/config/db');
 *   const { chain, reset } = require('../helpers');
 *
 *   beforeEach(() => reset());
 */

// ═══ 确保 JWT_SECRET 在任何模块加载前设置 ═══
process.env.JWT_SECRET = 'test-secret-key';
process.env.JWT_EXPIRES_IN = '7d';
process.env.NODE_ENV = 'test';

const db = require('../src/config/db');

/** 重置所有 mock 状态 */
function reset() {
  db._reset();
}

/**
 * 链式预设 execute 的多次返回值
 *
 * mysql2 的 pool.execute() 返回 [rows, fields]，
 * chain() 自动包裹为 [[yourData], []] 模拟该格式。
 *
 * 示例:
 *   chain(
 *     [{ user_id: 1 }],   // 第1次 query → [{ user_id: 1 }]
 *     [{ insertId: 42 }],  // 第2次 query → [{ insertId: 42 }]
 *   );
 */
function chain(...resultsList) {
  const pool = db._getPool();
  pool.execute = jest.fn();
  for (const rows of resultsList) {
    // 模拟 mysql2 的 [rows, fields] 返回格式
    pool.execute.mockResolvedValueOnce([rows, []]);
  }
}

module.exports = { reset, chain };
