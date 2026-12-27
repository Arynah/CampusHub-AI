const { query } = require('../config/db');

/**
 * 评价 + 申诉 数据访问层
 */
const ReviewModel = {

  // ==================== 评价 CRUD ====================

  /** 创建评价 */
  create(review, run = query) {
    return run(
      `INSERT INTO review
         (order_id, reviewer_id, target_user_id, star,
          punctual_score, communication_score, completion_score, content)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        review.orderId, review.reviewerId, review.targetUserId,
        review.star, review.punctualScore || 3,
        review.communicationScore || 3, review.completionScore || 3,
        review.content || null,
      ],
    );
  },

  /** 按订单查询评价列表 */
  findByOrder(orderId) {
    return query('SELECT * FROM review WHERE order_id = ?', [orderId]);
  },

  /** 查询用户收到的评价 */
  findByTargetUser(userId, { page = 1, size = 20 } = {}) {
    return query(
      `SELECT r.*, u.nickname AS reviewer_nickname, u.avatar AS reviewer_avatar
       FROM review r JOIN user u ON r.reviewer_id = u.user_id
       WHERE r.target_user_id = ?
       ORDER BY r.create_time DESC LIMIT ? OFFSET ?`,
      [userId, Number(size), (Number(page) - 1) * Number(size)],
    );
  },

  /** 统计用户收到的评价数 */
  countByTargetUser(userId) {
    return query('SELECT COUNT(*) AS total FROM review WHERE target_user_id = ?', [userId]);
  },

  /** 按ID查评价 */
  findById(reviewId) {
    return query('SELECT * FROM review WHERE review_id = ?', [reviewId]);
  },

  /** 删除评价（管理员/申诉胜诉）*/
  delete(reviewId) {
    return query('DELETE FROM review WHERE review_id = ?', [reviewId]);
  },

  // ==================== 申诉 CRUD ====================

  /** 创建申诉 */
  createAppeal(appeal) {
    return query(
      `INSERT INTO appeal (review_id, user_id, reason) VALUES (?, ?, ?)`,
      [appeal.reviewId, appeal.userId, appeal.reason],
    );
  },

  /** 查询用户本月申诉次数 */
  countMonthlyAppeals(userId) {
    return query(
      `SELECT COUNT(*) AS total FROM appeal
       WHERE user_id = ? AND create_time >= DATE_FORMAT(NOW(), '%Y-%m-01')`,
      [userId],
    );
  },

  /** 管理员查申诉列表 */
  listAppeals({ page = 1, size = 20, status } = {}) {
    let sql = `SELECT a.*, r.star AS review_star, r.content AS review_content,
                  u.nickname AS appellant_nickname
               FROM appeal a
               JOIN review r ON a.review_id = r.review_id
               JOIN user u ON a.user_id = u.user_id
               WHERE 1=1`;
    const values = [];

    if (status) { sql += ' AND a.status = ?'; values.push(status); }

    sql += ' ORDER BY a.create_time DESC LIMIT ? OFFSET ?';
    values.push(Number(size), (Number(page) - 1) * Number(size));
    return query(sql, values);
  },

  /** 管理员处理申诉 */
  processAppeal(appealId, { status, handlerId, handleResult }) {
    return query(
      `UPDATE appeal SET status = ?, handler_id = ?, handle_result = ?, handle_time = NOW()
       WHERE appeal_id = ?`,
      [status, handlerId, handleResult || null, appealId],
    );
  },

  /** 按ID查申诉 */
  findAppealById(appealId) {
    return query('SELECT * FROM appeal WHERE appeal_id = ?', [appealId]);
  },
};

module.exports = ReviewModel;
