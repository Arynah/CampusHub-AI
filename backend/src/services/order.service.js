const OrderModel = require('../models/order.model');
const TaskModel = require('../models/task.model');
const UserModel = require('../models/user.model');
const MessageService = require('./message.service');
const { query } = require('../config/db');

// 信用分规则常量
const CREDIT = {
  INITIAL: 600,
  RECEIVER_CANCEL_TIMEOUT: -20,    // 接单方超时取消扣20 (UR-09)
  PUBLISHER_CANCEL_ARRIVED: -30,   // 发布方在已出发后取消扣30 (UR-10)
  REPORT_VERIFIED: -30,            // 举报核实最低扣分 (UR-35)
  REPORT_MAX: -100,                // 举报核实最高扣分
  DISPUTE_RESPONSIBLE: -50,        // 纠纷责任方扣50 (UR-43)
  CANCEL_NOFAULT_WINDOW_MS: 10 * 60 * 1000, // 10分钟无责取消窗口 (UR-09)
  PUBLISHER_CONFIRM_HOURS: 24,     // 发布者确认期24小时 (UR-11)
};

/**
 * 订单服务
 *
 * 核心业务规则：
 *   UR-08 一个任务只能被一人接单
 *   UR-09 接单方10分钟内无责取消，超时扣20信用分
 *   UR-10 发布方在接单方已出发后取消扣30信用分，补偿接单方5元优惠券
 *   UR-11 接单方点击"完成"后，发布方24小时内确认，超时自动确认
 *   UR-12 订单状态：ACCEPTED/IN_PROGRESS/PENDING_CONFIRM/COMPLETED/CANCELLED/DISPUTED
 */
const OrderService = {

  // ================================================================
  //  接 单
  // ================================================================

  /**
   * 接受任务（创建订单）
   *
   * 前置条件：用户已实名认证、信用分≥400、任务为OPEN、非己方任务、性别匹配
   */
  async acceptTask(taskId, userId) {
    // ── 前置校验：接单者状态 ──
    const userRows = await UserModel.findById(userId);
    if (userRows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }
    const user = userRows[0];

    if (user.verification_status !== 'VERIFIED') {
      throw Object.assign(new Error('用户未认证'), { statusCode: 403 });
    }
    if (user.credit_score < 400) {
      throw Object.assign(new Error('信用分不足400，无法接单'), { statusCode: 403 });
    }
    if (user.status !== 'ACTIVE') {
      throw Object.assign(new Error('账号状态异常，无法接单'), { statusCode: 403 });
    }

    // ── 校验任务 ──
    const taskRows = await TaskModel.findById(taskId);
    if (taskRows.length === 0) {
      throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
    }
    const task = taskRows[0];
    if (task.managed) throw Object.assign(new Error('请使用新版任务流程'), { statusCode: 409 });

    if (task.publisher_id === userId) {
      throw Object.assign(new Error('不能接自己发布的任务'), { statusCode: 400 });
    }
    // 已被取消/完成的任务不可接单
    if (!['OPEN', 'IN_PROGRESS'].includes(task.status)) {
      throw Object.assign(new Error('任务当前状态不可接单'), { statusCode: 409 });
    }

    // ── 性别限制检查（UR-21）──
    if (task.gender_limit === 'FEMALE_ONLY' && user.gender !== '女') {
      throw Object.assign(new Error('该任务仅限女生接单'), { statusCode: 403 });
    }
    if (task.gender_limit === 'MALE_ONLY' && user.gender !== '男') {
      throw Object.assign(new Error('该任务仅限男生接单'), { statusCode: 403 });
    }

    // ── 事务：锁定任务行 → 计数 → 判断上限 → 插入订单 → 满额更新状态 ──
    const result = await OrderModel.acceptInTransaction(taskId, userId);

    // ── 通知发布者 ──
    MessageService.sendSystemNotification({
      receiverId: task.publisher_id,
      title: '有人接单了',
      content: `${user.nickname || '一位用户'}接取了您的任务"${task.title}"`,
      type: 'ORDER_UPDATE',
      relatedId: result.insertId,
    }).catch(() => {});

    return {
      orderId: result.insertId,
      taskId,
      status: 'ACCEPTED',
    };
  },

  // ================================================================
  //  取消订单
  // ================================================================

  /**
   * 取消订单
   *
   * 规则：
   *   接单方取消：
   *     - 10分钟内 → 无罚（UR-09）
   *     - 超时     → 扣20信用分
   *   发布方取消：
   *     - 接单方未出发 → 无罚
   *     - 接单方已到达 → 扣30信用分 + 补偿接单方 (UR-10)
   */
  async cancelOrder(orderId, userId, reason = '') {
    // ── 查询订单 ──
    const rows = await OrderModel.findById(orderId);
    if (rows.length === 0) {
      throw Object.assign(new Error('订单不存在'), { statusCode: 404 });
    }
    const order = rows[0];

    // ── 校验取消权限 ──
    const isPublisher = order.publisher_id === userId;
    const isReceiver = order.receiver_id === userId;
    if (!isPublisher && !isReceiver) {
      throw Object.assign(new Error('无权取消该订单'), { statusCode: 403 });
    }

    // ── 校验状态 ──
    const cancellable = ['ACCEPTED', 'IN_PROGRESS'];
    if (!cancellable.includes(order.status)) {
      throw Object.assign(new Error('当前订单状态不允许取消'), { statusCode: 400 });
    }

    // ── 计算取消惩罚 ──
    let creditChange = 0;
    let creditReason = '';
    const cancelBy = isPublisher ? 'PUBLISHER' : 'RECEIVER';

    if (isReceiver) {
      // 接单方取消：10分钟无责窗口
      const acceptTime = new Date(order.accept_time);
      const elapsed = Date.now() - acceptTime.getTime();

      if (elapsed > CREDIT.CANCEL_NOFAULT_WINDOW_MS) {
        creditChange = CREDIT.RECEIVER_CANCEL_TIMEOUT;
        creditReason = '接单超10分钟后取消，扣除信用分20 (UR-09)';
      }
    } else {
      // 发布方取消：检查接单方是否已出发
      if (order.receiver_arrived === 1) {
        creditChange = CREDIT.PUBLISHER_CANCEL_ARRIVED;
        creditReason = '接单方已出发后取消任务，扣除信用分30 (UR-10)';
      }
    }

    // ── 更新订单 ──
    await OrderModel.updateStatus(orderId, 'CANCELLED', {
      cancel_reason: reason || null,
      cancel_by: cancelBy,
      cancel_time: new Date(),
    }, order.managed ? order.status : null);

    // ── 恢复任务状态 ──
    await TaskModel.updateStatus(order.task_id, order.managed ? 'CANCELLED' : 'OPEN');

    // ── 信用分扣减 ──
    if (creditChange !== 0) {
      await this._changeCredit(userId, creditChange, creditReason);
    }

    // ── 通知对方 ──
    const notifyId = isPublisher ? order.receiver_id : order.publisher_id;
    if (notifyId) {
      MessageService.sendSystemNotification({
        receiverId: notifyId,
        title: '订单已取消',
        content: `${cancelBy === 'PUBLISHER' ? '发布者' : '接单者'}取消了订单`,
        type: 'ORDER_UPDATE',
        relatedId: orderId,
      }).catch(() => {});
    }

    return {
      orderId,
      status: 'CANCELLED',
      creditChange,
      creditReason: creditReason || null,
    };
  },

  // ================================================================
  //  确认完成
  // ================================================================

  /**
   * 确认完成任务
   *
   * 流程：
   *   1. 接单方点击"完成" → receiver_confirmed=1, status→PENDING_CONFIRM
   *   2. 发布方在24小时内确认 → publisher_confirmed=1, status→COMPLETED
   *   3. 超时未确认无争议 → 自动完成
   *
   * @param {string} role  操作方身份 'receiver' | 'publisher'
   */
  async completeOrder(orderId, userId, tx) {
    // ── 查询订单 ──
    const rows = tx ? await tx.q('SELECT * FROM order_table WHERE order_id=? FOR UPDATE',[orderId])
      : await OrderModel.findById(orderId);
    if (rows.length === 0) {
      throw Object.assign(new Error('订单不存在'), { statusCode: 404 });
    }
    const order = rows[0];

    // ── 校验权限 ──
    const isPublisher = order.publisher_id === userId;
    const isReceiver = order.receiver_id === userId;
    if (!isPublisher && !isReceiver) {
      throw Object.assign(new Error('无权操作该订单'), { statusCode: 403 });
    }

    // ── 校验状态 ──
    if (order.managed) throw Object.assign(new Error('请使用新版履约卡片'),{statusCode:409});
    if (tx && (order.task_id!==tx.t.task_id || order.receiver_id!==tx.t.selected_helper_id ||
      order.publisher_id!==tx.t.publisher_id || order.status!==tx.t.phase ||
      (isPublisher && order.receiver_confirmed!==1))) {
      throw Object.assign(new Error('请刷新订单'),{statusCode:409});
    }
    const completable = ['ACCEPTED', 'IN_PROGRESS', 'PENDING_CONFIRM'];
    if (!completable.includes(order.status)) {
      throw Object.assign(new Error('当前订单状态不允许完成操作'), { statusCode: 400 });
    }

    let newStatus = order.status;
    const extra = {};

    if (isReceiver) {
      // 接单方点击"完成"
      if (order.receiver_confirmed === 1) {
        throw Object.assign(new Error('您已确认完成，请等待发布方确认'), { statusCode: 400 });
      }
      extra.receiver_confirmed = 1;
      extra.finish_time = new Date();
      newStatus = 'PENDING_CONFIRM';
    } else {
      // 发布方确认
      if (order.publisher_confirmed === 1) {
        throw Object.assign(new Error('您已确认完成'), { statusCode: 400 });
      }
      // 只有接收方先点了完成，发布方才能确认
      if (order.receiver_confirmed !== 1 && order.status !== 'PENDING_CONFIRM') {
        throw Object.assign(new Error('请等待接单方先确认完成'), { statusCode: 400 });
      }
      extra.publisher_confirmed = 1;
      newStatus = 'COMPLETED';
    }

    if (tx) {
      const {q}=tx;
      if (isReceiver) {
        await q('UPDATE order_table SET receiver_confirmed=1,finish_time=NOW(),status=? WHERE order_id=?',[newStatus,orderId]);
      } else {
        await q('UPDATE order_table SET publisher_confirmed=1,status=? WHERE order_id=?',[newStatus,orderId]);
        await q("UPDATE task SET status='COMPLETED' WHERE task_id=?",[order.task_id]);
        await q('DELETE FROM ai_handoff WHERE order_id=?',[orderId]);
      }
      for (const uid of isReceiver?[order.publisher_id]:[order.receiver_id,order.publisher_id]) {
        await q('INSERT INTO message(receiver_id,title,content,type,related_id) VALUES(?,?,?,?,?)',
          [uid,'履约进度',isReceiver?'请确认完成':'订单已完成，请互评',isReceiver?'ORDER_UPDATE':'REVIEW_NOTICE',orderId]);
      }
      return {orderId,status:newStatus};
    }

    // ── 更新订单 ──
    await OrderModel.updateStatus(orderId, newStatus, extra, order.managed ? order.status : null);

    // ── 订单完成后的联动 ──
    if (newStatus === 'COMPLETED') {
      await TaskModel.updateStatus(order.task_id, 'COMPLETED');
      // 通知双方互评
      const both = [order.publisher_id, order.receiver_id].filter(Boolean);
      both.forEach(uid => {
        MessageService.sendSystemNotification({
          receiverId: uid,
          title: '订单已完成',
          content: '订单已完成，请前往评价对方',
          type: 'REVIEW_NOTICE',
          relatedId: orderId,
        }).catch(() => {});
      });
    } else if (newStatus === 'PENDING_CONFIRM') {
      // 通知发布者确认
      MessageService.sendSystemNotification({
        receiverId: order.publisher_id,
        title: '请确认完成',
        content: '接单方已确认完成，请确认',
        type: 'ORDER_UPDATE',
        relatedId: orderId,
      }).catch(() => {});
    }

    return {
      orderId,
      status: newStatus,
      publisherConfirmed: extra.publisher_confirmed || order.publisher_confirmed,
      receiverConfirmed: extra.receiver_confirmed || order.receiver_confirmed,
    };
  },

  // ================================================================
  //  订单详情
  // ================================================================

  /** 查询订单详情（含任务+双方信息） */
  async getOrderDetail(orderId, actor) {
    const rows = await OrderModel.findById(orderId);
    if (rows.length === 0) {
      throw Object.assign(new Error('订单不存在'), { statusCode: 404 });
    }
    if (!Number.isSafeInteger(actor) || ![rows[0].publisher_id,rows[0].receiver_id].includes(actor))
      throw Object.assign(new Error('无权访问'),{statusCode:403});
    return formatOrder(rows[0]);
  },

  // ================================================================
  //  订单历史
  // ================================================================

  /** 查询用户订单历史（作为发布者时，同时包含未被接单的 OPEN 任务） */
  async getOrderHistory(userId, { page, size, status, role }) {
    const pageNum = Number(page || 1);
    const pageSize = Number(size || 20);

    if (role === 'publisher') {
      // ── 同时查订单 + 未被接单的 OPEN 任务 ──
      const [orderRecords, orderCountResult] = await Promise.all([
        // 取全部订单用于合并（数量有限，忽略全量性能）
        OrderModel.findByUser(userId, { page: 1, size: 99999, status, role }),
        OrderModel.countByUser(userId, { status, role }),
      ]);

      // 查询我发布的无订单任务（OPEN + 已取消的）
      const myTasks = await TaskModel.findByPublisher(userId, { page: 1, size: 99999 });
      const tasksInOrders = new Set(orderRecords.map(o => o.task_id));
      const standaloneTasks = myTasks.filter(
        t => (t.status === 'OPEN' || t.status === 'CANCELLED') && !tasksInOrders.has(t.task_id),
      );

      // ── 格式化 & 合并 ──
      const formattedOrders = orderRecords.map(formatOrder);
      const formattedTasks = standaloneTasks.map(t => ({
        orderId: null,               // 无订单号
        taskId: t.task_id,
        publisherId: t.publisher_id,
        receiverId: null,
        status: t.status === 'CANCELLED' ? 'CANCELLED' : 'TASK_OPEN',
        publisherConfirmed: 0,
        receiverConfirmed: 0,
        receiverArrived: 0,
        cancelReason: null,
        cancelBy: null,
        cancelTime: null,
        acceptTime: null,
        finishTime: null,
        createTime: t.publish_time,
        task: {
          title: t.title,
          category: t.category,
          description: t.description,
          reward: t.reward,
          location: t.location,
          deadline: t.deadline,
        },
        publisher: null,   // 自己就是发布者，无需展示自己
        receiver: null,
      }));

      const all = [...formattedOrders, ...formattedTasks];
      all.sort((a, b) => new Date(b.createTime || 0) - new Date(a.createTime || 0));

      const total = all.length;
      const offset = (pageNum - 1) * pageSize;
      const records = all.slice(offset, offset + pageSize);

      return { records, total, page: pageNum, size: pageSize };
    }

    // ── 接单者视角（原有逻辑）──
    const [records, countResult] = await Promise.all([
      OrderModel.findByUser(userId, { page, size, status, role }),
      OrderModel.countByUser(userId, { status, role }),
    ]);

    return {
      records: records.map(formatOrder),
      total: countResult[0].total,
      page: Number(page || 1),
      size: Number(size || 20),
    };
  },

  // ================================================================
  //  内部工具方法
  // ================================================================

  // ================================================================
  //  待评价订单
  // ================================================================

  /** 查询当前用户待评价的已完成订单 */
  async getPendingReviews(userId, { page, size }) {
    const ReviewModel = require('../models/review.model');
    const pageNum = Number(page || 1);
    const pageSize = Number(size || 20);

    // 查所有已完成且用户参与的订单（字段与 findById 对齐）
    const { query } = require('../config/db');
    const sql = `
      SELECT o.*,
        t.title AS task_title, t.category AS task_category,
        t.description AS task_description, t.reward AS task_reward,
        t.location AS task_location, t.deadline AS task_deadline,
        pu.student_id AS publisher_student_id, pu.nickname AS publisher_nickname,
        pu.avatar AS publisher_avatar, pu.gender AS publisher_gender,
        pu.dormitory AS publisher_dormitory,
        ru.student_id AS receiver_student_id, ru.nickname AS receiver_nickname,
        ru.avatar AS receiver_avatar, ru.gender AS receiver_gender,
        ru.dormitory AS receiver_dormitory
      FROM order_table o
      JOIN task t ON o.task_id = t.task_id
      JOIN user pu ON o.publisher_id = pu.user_id
      LEFT JOIN user ru ON o.receiver_id = ru.user_id
      WHERE o.status = 'COMPLETED'
        AND (o.publisher_id = ? OR o.receiver_id = ?)
      ORDER BY o.finish_time DESC
    `;
    const allOrders = await query(sql, [userId, userId]);

    // 过滤：用户还没评价的
    const pending = [];
    for (const o of allOrders) {
      const reviews = await ReviewModel.findByOrder(o.order_id);
      const hasReviewed = reviews.some(r => r.reviewer_id === userId);
      if (!hasReviewed) {
        pending.push(formatOrder(o));
      }
    }

    const total = pending.length;
    const offset = (pageNum - 1) * pageSize;
    return {
      records: pending.slice(offset, offset + pageSize),
      total,
      page: pageNum,
      size: pageSize,
    };
  },

  /**
   * 信用分变动（同步更新 user.credit_score + 写入 credit_record）
   */
  async _changeCredit(userId, changeValue, reason) {
    // 1. 查询当前信用分
    const users = await UserModel.findById(userId);
    if (users.length === 0) return;

    const newScore = Math.max(0, Math.min(1000, users[0].credit_score + changeValue));

    // 2. 更新 user 表
    await UserModel.updateCreditScore(userId, newScore);

    // 3. 写入变动流水
    await query(
      `INSERT INTO credit_record (user_id, change_value, reason) VALUES (?, ?, ?)`,
      [userId, changeValue, reason],
    );

    // 4. 低分冻结检查（UR-36）
    if (newScore < 200) {
      await UserModel.setStatus(userId, 'FROZEN');
    }
  },
};

// ==================== 工具函数 ====================

/**
 * 格式化订单输出
 */
function formatOrder(row) {
  return {
    orderId: row.order_id,
    taskId: row.task_id,
    publisherId: row.publisher_id,
    receiverId: row.receiver_id,
    status: row.status,
    publisherConfirmed: row.publisher_confirmed,
    receiverConfirmed: row.receiver_confirmed,
    receiverArrived: row.receiver_arrived,
    cancelReason: row.cancel_reason,
    cancelBy: row.cancel_by,
    cancelTime: row.cancel_time,
    acceptTime: row.accept_time,
    finishTime: row.finish_time,
    createTime: row.create_time,
    // 任务摘要
    task: row.task_title ? {
      title: row.task_title,
      category: row.task_category,
      description: row.task_description,
      reward: row.task_reward,
      location: row.task_location,
      deadline: row.task_deadline,
    } : undefined,
    // 双方信息
    publisher: row.publisher_student_id ? {
      studentId: row.publisher_student_id,
      nickname: row.publisher_nickname,
      avatar: row.publisher_avatar,
      gender: row.publisher_gender,
      dormitory: row.publisher_dormitory,
    } : undefined,
    receiver: row.receiver_student_id ? {
      studentId: row.receiver_student_id,
      nickname: row.receiver_nickname,
      avatar: row.receiver_avatar,
      gender: row.receiver_gender,
      dormitory: row.receiver_dormitory,
    } : undefined,
  };
}

module.exports = OrderService;
