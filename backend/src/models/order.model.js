const { query, transaction } = require('../config/db');

/**
 * 订单数据访问层
 */
const OrderModel = {

  // ==================== 查询 ====================

  /** 按 ID 查订单（JOIN 任务+双方用户信息） */
  async findById(orderId) {
    return query(
      `SELECT
        o.*, EXISTS(SELECT 1 FROM ai_flow f WHERE f.order_id=o.order_id) AS managed,
        -- 任务信息
        t.title        AS task_title,
        t.category     AS task_category,
        t.description  AS task_description,
        t.reward       AS task_reward,
        t.location     AS task_location,
        t.deadline     AS task_deadline,
        -- 发布者
        pu.student_id  AS publisher_student_id,
        pu.nickname    AS publisher_nickname,
        pu.avatar      AS publisher_avatar,
        pu.gender      AS publisher_gender,
        pu.dormitory   AS publisher_dormitory,
        -- 接单者
        ru.student_id  AS receiver_student_id,
        ru.nickname    AS receiver_nickname,
        ru.avatar      AS receiver_avatar,
        ru.gender      AS receiver_gender,
        ru.dormitory   AS receiver_dormitory
      FROM order_table o
      JOIN task t          ON o.task_id = t.task_id
      JOIN user pu         ON o.publisher_id = pu.user_id
      LEFT JOIN user ru    ON o.receiver_id = ru.user_id
      WHERE o.order_id = ?`,
      [orderId],
    );
  },

  /** 按任务 ID 查订单 */
  async findByTaskId(taskId) {
    return query('SELECT * FROM order_table WHERE task_id = ?', [taskId]);
  },

  /** 按用户查询订单历史（作为发布者或接单者） */
  async findByUser(userId, { page = 1, size = 20, status, role }) {
    let sql = `
      SELECT o.*,
        t.title AS task_title, t.category AS task_category, t.reward AS task_reward,
        pu.nickname AS publisher_nickname,
        ru.nickname AS receiver_nickname
      FROM order_table o
      JOIN task t      ON o.task_id = t.task_id
      JOIN user pu     ON o.publisher_id = pu.user_id
      LEFT JOIN user ru ON o.receiver_id = ru.user_id
      WHERE 1=1
    `;
    const values = [];

    if (role === 'publisher') {
      sql += ' AND o.publisher_id = ?';
      values.push(userId);
    } else if (role === 'receiver') {
      sql += ' AND o.receiver_id = ?';
      values.push(userId);
    } else {
      sql += ' AND (o.publisher_id = ? OR o.receiver_id = ?)';
      values.push(userId, userId);
    }

    if (status) {
      sql += ' AND o.status = ?';
      values.push(status);
    }

    sql += ' ORDER BY o.create_time DESC LIMIT ? OFFSET ?';
    values.push(Number(size), (Number(page) - 1) * Number(size));

    return query(sql, values);
  },

  /** 订单历史计数 */
  async countByUser(userId, { status, role }) {
    let sql = 'SELECT COUNT(*) AS total FROM order_table WHERE 1=1';
    const values = [];

    if (role === 'publisher') {
      sql += ' AND publisher_id = ?';
      values.push(userId);
    } else if (role === 'receiver') {
      sql += ' AND receiver_id = ?';
      values.push(userId);
    } else {
      sql += ' AND (publisher_id = ? OR receiver_id = ?)';
      values.push(userId, userId);
    }

    if (status) {
      sql += ' AND status = ?';
      values.push(status);
    }

    return query(sql, values);
  },

  // ==================== 写入 ====================

  /** 创建订单 */
  async create(order) {
    return query(
      `INSERT INTO order_table
         (task_id, publisher_id, receiver_id, status, accept_time)
       VALUES (?, ?, ?, ?, ?)`,
      [
        order.taskId,
        order.publisherId,
        order.receiverId,
        order.status || 'ACCEPTED',
        order.acceptTime || new Date(),
      ],
    );
  },

  /** 更新订单状态 */
  async updateStatus(orderId, status, extra = {}, expectedPhase = null) {
    const sets = ['status = ?'];
    const values = [status];

    for (const [key, val] of Object.entries(extra)) {
      sets.push(`${key} = ?`);
      values.push(val);
    }

    values.push(orderId);
    const sql = `UPDATE order_table SET ${sets.join(', ')} WHERE order_id = ?`;
    if (!expectedPhase) return query(sql, values);
    return transaction(async conn => {
      // Like handoff reads, lock the flow before the order.
      const [[flow]] = await conn.execute(
        'SELECT phase,version,task_id FROM ai_flow WHERE order_id=? FOR UPDATE', [orderId],
      );
      if (flow?.phase !== expectedPhase)
        throw Object.assign(new Error('订单已更新，请刷新'), { statusCode: 409 });
      const [result] = await conn.execute(sql + ' AND status=?', [...values, expectedPhase]);
      if (!result.affectedRows)
        throw Object.assign(new Error('订单已更新，请刷新'), { statusCode: 409 });
      await conn.execute('UPDATE ai_flow SET phase=?,version=version+1 WHERE order_id=?',[status,orderId]);
      const [[order]] = await conn.execute('SELECT publisher_id,receiver_id FROM order_table WHERE order_id=?',[orderId]);
      await require('../agent/events').append(async (sql,args)=>(await conn.execute(sql,args))[0],
        [order.publisher_id,order.receiver_id],'task.changed',{taskId:flow.task_id,version:flow.version+1});
      if (['CANCELLED','COMPLETED'].includes(status))
        await conn.execute('DELETE FROM ai_handoff WHERE order_id=?',[orderId]);
      return result;
    });
  },

  // ==================== 事务包装 ====================

  /**
   * 在事务中接单（创建订单 + 更新任务状态）
   * 支持多人接单：锁定任务行 → 计数 → 判断是否达上限 → 插入 → 满额更新状态
   */
  async acceptInTransaction(taskId, receiverId) {
    return transaction(async (conn) => {
      // 1. 锁定任务行防止并发接单
      const [tasks] = await conn.execute(
        'SELECT * FROM task WHERE task_id = ? AND NOT EXISTS (SELECT 1 FROM ai_flow WHERE ai_flow.task_id=task.task_id) FOR UPDATE',
        [taskId],
      );
      if (tasks.length === 0) throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
      const task = tasks[0];

      // 2. 计数当前活跃接单（排除已取消的）
      const [cntRows] = await conn.execute(
        "SELECT COUNT(*) AS cnt FROM order_table WHERE task_id = ? AND status != 'CANCELLED'",
        [taskId],
      );
      const currentCount = cntRows[0].cnt;
      const maxAcceptors = task.max_acceptors || 1;

      if (currentCount >= maxAcceptors) {
        throw Object.assign(new Error('任务接单人数已满'), { statusCode: 409 });
      }

      // 2.5 检查是否已有活跃订单（防同一人重复接单，但允许取消后重接）
      const [dupRows] = await conn.execute(
        "SELECT COUNT(*) AS cnt FROM order_table WHERE task_id = ? AND receiver_id = ? AND status != 'CANCELLED'",
        [taskId, receiverId],
      );
      if (dupRows[0].cnt > 0) {
        throw Object.assign(new Error('您已接单，不能重复接单'), { statusCode: 409 });
      }

      // 3. 插入订单
      const [result] = await conn.execute(
        `INSERT INTO order_table (task_id, publisher_id, receiver_id, status, accept_time)
         VALUES (?, ?, ?, 'ACCEPTED', NOW())`,
        [taskId, task.publisher_id, receiverId],
      );

      // 4. 满额 → 更新任务状态为 IN_PROGRESS
      if (currentCount + 1 >= maxAcceptors) {
        await conn.execute(
          'UPDATE task SET status = ? WHERE task_id = ?',
          ['IN_PROGRESS', taskId],
        );
      }

      return result;
    });
  },
};

module.exports = OrderModel;
