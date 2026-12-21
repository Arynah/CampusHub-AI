const UserModel = require('../models/user.model');
const TaskModel = require('../models/task.model');
const OrderModel = require('../models/order.model');
const ReportModel = require('../models/report.model');
const ReviewModel = require('../models/review.model');
const { query } = require('../config/db');
const bcrypt = require('bcryptjs');
const { generateToken } = require('../middleware/auth');

// 违规处理梯度 (UR-41)
const VIOLATION_PENALTIES = [
  { level: 1, action: 'WARN',    creditChange: -20,  message: '首次违规：警告 + 扣20信用分' },
  { level: 2, action: 'MUTE',    creditChange: -50,  message: '第二次违规：禁言7天 + 扣50信用分' },
  { level: 3, action: 'BAN',     creditChange: -100, message: '第三次违规：永久封号' },
];

const AdminService = {

  // ================================================================
  //  管理员登录
  // ================================================================

  async login(username, password) {
    const rows = await query('SELECT * FROM user WHERE student_id = ? AND role = ?', [username, 'ADMIN']);
    if (rows.length === 0) {
      throw Object.assign(new Error('管理员账号不存在'), { statusCode: 401 });
    }

    const admin = rows[0];
    if (!bcrypt.compareSync(password, admin.password_hash)) {
      throw Object.assign(new Error('密码错误'), { statusCode: 401 });
    }

    const token = generateToken({
      userId: admin.user_id, studentId: admin.student_id, role: 'ADMIN',
    });

    return { token, adminId: admin.user_id, username: admin.student_id };
  },

  // ================================================================
  //  用户管理
  // ================================================================

  /** 用户列表 */
  async listUsers({ page, size, keyword, status, verificationStatus }) {
    const [records, countResult] = await Promise.all([
      UserModel.list({ page, size, keyword, status, verificationStatus }),
      UserModel.count({ keyword, status, verificationStatus }),
    ]);

    return {
      records: records.map(require('./auth.service').sanitizeUser),
      total: countResult[0].total,
      page: Number(page || 1),
      size: Number(size || 20),
    };
  },

  /** 封禁/解封用户 */
  async setUserStatus(userId, status, reason) {
    if (!['ACTIVE', 'FROZEN', 'BANNED'].includes(status)) {
      throw Object.assign(new Error('状态无效'), { statusCode: 400 });
    }

    const rows = await UserModel.findById(userId);
    if (rows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }

    await UserModel.setStatus(userId, status);

    // 记录信用变动
    if (status === 'BANNED') {
      await query(
        `INSERT INTO credit_record (user_id, change_value, reason) VALUES (?, ?, ?)`,
        [userId, -100, `管理员封号: ${reason || '违规行为'}`],
      );
    }

    return { userId, status };
  },

  /** 手动调整信用分（±50以内）(UR-47) */
  async adjustCredit(userId, changeValue, reason) {
    if (Math.abs(changeValue) > 50) {
      throw Object.assign(new Error('单次调整不能超过±50'), { statusCode: 400 });
    }
    if (!reason) {
      throw Object.assign(new Error('必须填写调整原因'), { statusCode: 400 });
    }

    const rows = await UserModel.findById(userId);
    if (rows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }

    const newScore = Math.max(0, Math.min(1000, rows[0].credit_score + changeValue));
    await UserModel.updateCreditScore(userId, newScore);
    await query(
      `INSERT INTO credit_record (user_id, change_value, reason) VALUES (?, ?, ?)`,
      [userId, changeValue, `管理员手动调整: ${reason}`],
    );

    return { userId, newScore, changeValue };
  },

  // ================================================================
  //  内容管理
  // ================================================================

  /** 删除违规任务 (UR-48) */
  async deleteTask(taskId, reason) {
    const rows = await TaskModel.findById(taskId);
    if (rows.length === 0) {
      throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
    }

    await TaskModel.delete(taskId);

    // 扣发布者10分
    const publisher = rows[0].publisher_id;
    const users = await UserModel.findById(publisher);
    if (users.length > 0) {
      const newScore = Math.max(0, users[0].credit_score - 10);
      await UserModel.updateCreditScore(publisher, newScore);
      await query(
        `INSERT INTO credit_record (user_id, change_value, reason) VALUES (?, ?, ?)`,
        [publisher, -10, `任务被管理员删除: ${reason || '违规内容'}`],
      );
    }

    return { taskId, deleted: true };
  },

  // ================================================================
  //  举报处理 (UR-39~UR-41)
  // ================================================================

  /** 举报列表 */
  async listReports({ page, size, status, reportType }) {
    const [records, countResult] = await Promise.all([
      ReportModel.list({ page, size, status, reportType }),
      ReportModel.count({ status, reportType }),
    ]);

    return {
      records: records.map(r => ({
        reportId: r.report_id, reporterId: r.reporter_id,
        targetType: r.target_type, targetId: r.target_id,
        reportType: r.report_type, reason: r.reason,
        status: r.status, createTime: r.create_time,
        handlerId: r.handler_id, handleResult: r.handle_result,
        reporter: { nickname: r.reporter_nickname },
      })),
      total: countResult[0].total,
      page: Number(page || 1),
      size: Number(size || 20),
    };
  },

  /** 处理举报 */
  async processReport(reportId, adminId, { verdict, handleResult }) {
    const validVerdicts = ['APPROVED', 'REJECTED', 'WARNED', 'SCORE_DEDUCTED', 'BANNED'];
    if (!validVerdicts.includes(verdict)) {
      throw Object.assign(new Error(`处理结果无效，可选: ${validVerdicts.join('/')}`),
        { statusCode: 400 });
    }

    const rows = await ReportModel.findById(reportId);
    if (rows.length === 0) {
      throw Object.assign(new Error('举报不存在'), { statusCode: 404 });
    }
    if (rows[0].status !== 'PENDING') {
      throw Object.assign(new Error('该举报已处理'), { statusCode: 409 });
    }

    // 更新举报状态
    await ReportModel.process(reportId, { status: verdict, handlerId: adminId, handleResult });

    // 如果核实违规，应用惩罚
    if (['WARNED', 'SCORE_DEDUCTED', 'BANNED'].includes(verdict)) {
      // 查找被举报对象
      const report = rows[0];
      let targetUserId = null;

      if (report.target_type === 'TASK') {
        const tasks = await TaskModel.findById(report.target_id);
        if (tasks.length > 0) targetUserId = tasks[0].publisher_id;
      } else if (report.target_type === 'USER') {
        targetUserId = report.target_id;
      }

      if (targetUserId) {
        // 查询该用户历史违规次数
        const prevReports = await query(
          `SELECT COUNT(*) AS cnt FROM report
           WHERE status IN ('WARNED','SCORE_DEDUCTED','BANNED')
             AND ((target_type='TASK' AND target_id IN (SELECT task_id FROM task WHERE publisher_id=?))
               OR (target_type='USER' AND target_id=?))`,
          [targetUserId, targetUserId],
        );
        const violationLevel = Math.min((prevReports[0].cnt || 0) + 1, 3);
        const penalty = VIOLATION_PENALTIES[violationLevel - 1];

        // 信用扣分
        const users = await UserModel.findById(targetUserId);
        if (users.length > 0) {
          const newScore = Math.max(0, users[0].credit_score + penalty.creditChange);
          await UserModel.updateCreditScore(targetUserId, newScore);
          await query(
            `INSERT INTO credit_record (user_id, change_value, reason) VALUES (?, ?, ?)`,
            [targetUserId, penalty.creditChange, penalty.message],
          );

          // 第三次永久封号
          if (penalty.action === 'BAN') {
            await UserModel.setStatus(targetUserId, 'BANNED');
          }
        }
      }
    }

    return { reportId, verdict };
  },

  // ================================================================
  //  纠纷仲裁 (UR-42~UR-43)
  // ================================================================

  /**
   * 管理员仲裁纠纷
   * 裁定责任方扣50信用分，平台备用金赔付
   */
  async arbitrateDispute(orderId, { responsibleParty, compensation, reason }) {
    if (!['PUBLISHER', 'RECEIVER'].includes(responsibleParty)) {
      throw Object.assign(new Error('责任方无效'), { statusCode: 400 });
    }

    const orders = await OrderModel.findById(orderId);
    if (orders.length === 0) {
      throw Object.assign(new Error('订单不存在'), { statusCode: 404 });
    }
    const order = orders[0];

    // 标记订单为争议中并裁定
    await query(
      `UPDATE order_table SET status = 'DISPUTED' WHERE order_id = ?`,
      [orderId],
    );

    // 责任方扣50分 (UR-43)
    const targetUserId = responsibleParty === 'PUBLISHER'
      ? order.publisher_id : order.receiver_id;

    if (targetUserId) {
      const users = await UserModel.findById(targetUserId);
      if (users.length > 0) {
        const newScore = Math.max(0, users[0].credit_score - 50);
        await UserModel.updateCreditScore(targetUserId, newScore);
        await query(
          `INSERT INTO credit_record (user_id, change_value, reason) VALUES (?, ?, ?)`,
          [targetUserId, -50, `纠纷仲裁责任方: ${reason || '管理员裁定'}`],
        );

        if (newScore < 200) {
          await UserModel.setStatus(targetUserId, 'FROZEN');
        }
      }
    }

    return { orderId, responsibleParty, compensation: compensation || 0 };
  },

  // ================================================================
  //  数据统计 (UR-46 看板)
  // ================================================================

  async getDashboardStats() {
    const [
      userCount,
      taskCount,
      orderCount,
      todayTasks,
      todayOrders,
      categoryDist,
      creditDist,
    ] = await Promise.all([
      query('SELECT COUNT(*) AS total FROM user WHERE role = ?', ['USER']),
      query('SELECT COUNT(*) AS total FROM task'),
      query('SELECT COUNT(*) AS total FROM order_table'),
      query('SELECT COUNT(*) AS total FROM task WHERE DATE(publish_time) = CURDATE()'),
      query('SELECT COUNT(*) AS total FROM order_table WHERE DATE(create_time) = CURDATE()'),
      query(`SELECT category, COUNT(*) AS cnt FROM task GROUP BY category`),
      query(`SELECT
               CASE WHEN credit_score < 200 THEN '0-199'
                    WHEN credit_score < 400 THEN '200-399'
                    WHEN credit_score < 600 THEN '400-599'
                    WHEN credit_score < 800 THEN '600-799'
                    ELSE '800-1000' END AS range_,
               COUNT(*) AS cnt
             FROM user WHERE role = 'USER'
             GROUP BY range_`),
    ]);

    return {
      overview: {
        totalUsers: userCount[0].total,
        totalTasks: taskCount[0].total,
        totalOrders: orderCount[0].total,
        todayNewTasks: todayTasks[0].total,
        todayNewOrders: todayOrders[0].total,
      },
      categoryDistribution: categoryDist.map(r => ({ category: r.category, count: r.cnt })),
      creditDistribution: creditDist.map(r => ({ range: r.range_, count: r.cnt })),
    };
  },
};

module.exports = AdminService;
