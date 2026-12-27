const ReviewModel = require('../models/review.model');
const UserModel = require('../models/user.model');
const OrderModel = require('../models/order.model');
const MessageService = require('./message.service');
const { query, transaction } = require('../config/db');

// 信用分规则 (UR-35)
const STAR_SCORE_MAP = { 5: 5, 4: 2, 3: 0, 2: -10, 1: -20 };

/**
 * 评价与信用体系服务
 */
const CreditService = {

  // ================================================================
  //  提交评价
  // ================================================================

  /**
   * 对已完成的订单进行评价
   *
   * 规则：
   *   - 订单状态必须为 COMPLETED
   *   - 评价者必须是订单的发布者或接单者
   *   - 同一人对同一订单只能评价一次
   *   - 评价后自动更新被评价者的信用分（总分+三维分）
   */
  async submitReview(data, reviewerId) {
    const { orderId, star, punctualScore, communicationScore, completionScore, content } = data;

    // ── 校验星级 ──
    if (!Number.isSafeInteger(orderId) || orderId<1 || !Number.isInteger(star) ||
      [star,punctualScore,communicationScore,completionScore].some(v=>v!==undefined &&
        (!Number.isInteger(v)||v<1||v>5)) || (content!=null &&
        (typeof content!=='string'||content.length>500||require('../agent/policy').sensitive.test(content.normalize('NFKC'))))) {
      throw Object.assign(new Error('星级评分范围为1-5'), { statusCode: 400 });
    }

    // ── 查询订单 ──
    const orders = await OrderModel.findById(orderId);
    if (orders.length === 0) {
      throw Object.assign(new Error('订单不存在'), { statusCode: 404 });
    }
    const order = orders[0];

    if (order.status !== 'COMPLETED') {
      throw Object.assign(new Error('只能对已完成的订单评价'), { statusCode: 400 });
    }

    // ── 确定评价方向 ──
    const isPublisher = order.publisher_id === reviewerId;
    const isReceiver = order.receiver_id === reviewerId;
    if (!isPublisher && !isReceiver) {
      throw Object.assign(new Error('无权评价该订单'), { statusCode: 403 });
    }

    const targetUserId = isPublisher ? order.receiver_id : order.publisher_id;

    // ── 防重复评价 ──
    const existing = await ReviewModel.findByOrder(orderId);
    const alreadyReviewed = existing.some(r => r.reviewer_id === reviewerId);
    if (alreadyReviewed) {
      throw Object.assign(new Error('您已对该订单评价过'), { statusCode: 409 });
    }

    // ── 创建评价 ──
    const result = await transaction(async conn=>{
      const run=async(sql,args)=>(await conn.execute(sql,args))[0];
      const [locked]=await run('SELECT status,publisher_id,receiver_id FROM order_table WHERE order_id=? FOR UPDATE',[orderId]);
      if(locked?.status!=='COMPLETED'||locked.publisher_id!==order.publisher_id||locked.receiver_id!==order.receiver_id)
        throw Object.assign(new Error('订单已变化'),{statusCode:409});
      const inserted=await ReviewModel.create({
      orderId, reviewerId, targetUserId, star,
      punctualScore: punctualScore || 3,
      communicationScore: communicationScore || 3,
      completionScore: completionScore || 3,
      content: content || null,
    },run);

    // ── 更新信用分 ──
    await this._applyReviewScore(targetUserId, star, punctualScore, communicationScore, completionScore, orderId,run);
      return inserted;
    });

    // ── 通知被评价者 ──
    MessageService.sendSystemNotification({
      receiverId: targetUserId,
      title: '收到新评价',
      content: `您收到了一条${star}星评价`,
      type: 'REVIEW_NOTICE',
      relatedId: orderId,
    }).catch(() => {});

    return { reviewId: result.insertId };
  },

  // ================================================================
  //  信用分查询
  // ================================================================

  /**
   * 查询用户信用分（总分 + 三维分）
   */
  async getUserCredit(userId) {
    const rows = await UserModel.findById(userId);
    if (rows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }

    const u = rows[0];
    return {
      userId: u.user_id,
      totalScore: u.credit_score,
      punctualityScore: u.punctuality_score,
      communicationScore: u.communication_score,
      completionScore: u.completion_score,
    };
  },

  /**
   * 查询用户历史评价
   */
  async getUserReviews(userId, { page, size } = {}) {
    const [records, countResult] = await Promise.all([
      ReviewModel.findByTargetUser(userId, { page, size }),
      ReviewModel.countByTargetUser(userId),
    ]);

    return {
      records: records.map(r => ({
        reviewId: r.review_id,
        orderId: r.order_id,
        star: r.star,
        punctualScore: r.punctual_score,
        communicationScore: r.communication_score,
        completionScore: r.completion_score,
        content: r.content,
        createTime: r.create_time,
        reviewer: { nickname: r.reviewer_nickname, avatar: r.reviewer_avatar },
      })),
      total: countResult[0].total,
      page: Number(page || 1),
      size: Number(size || 20),
    };
  },

  // ================================================================
  //  互评开启（由订单模块在完成时调用）
  // ================================================================

  /**
   * 订单完成后，检查双方是否都已评价
   * 如果7天内未评价，系统默认给4星 (UR-34)
   */
  async checkAutoReview(orderId) {
    const reviews = await ReviewModel.findByOrder(orderId);
    if (reviews.length >= 2) return; // 双方都评了

    // TODO: 定时任务 —— 订单完成7天后，对未评价方自动给4星
    // 当前版本暂不实现定时任务，在查询时检查
  },

  // ================================================================
  //  申 诉
  // ================================================================

  /**
   * 用户对不公正评价发起申诉 (UR-38)
   * 限制：每人每月最多3次
   */
  async submitAppeal(userId, { reviewId, reason }) {
    if (!reason || !reason.trim()) {
      throw Object.assign(new Error('申诉原因不能为空'), { statusCode: 400 });
    }

    // ── 本月申诉次数检查 ──
    const countResult = await ReviewModel.countMonthlyAppeals(userId);
    if (countResult[0].total >= 3) {
      throw Object.assign(new Error('本月申诉次数已达上限（3次）'), { statusCode: 429 });
    }

    // ── 评价存在性检查 ──
    const reviews = await ReviewModel.findById(reviewId);
    if (reviews.length === 0) {
      throw Object.assign(new Error('评价不存在'), { statusCode: 404 });
    }

    // ── 只能申诉别人给自己的评价 ──
    if (reviews[0].target_user_id !== userId) {
      throw Object.assign(new Error('只能申诉针对自己的评价'), { statusCode: 403 });
    }

    const result = await ReviewModel.createAppeal({ reviewId, userId, reason });
    return { appealId: result.insertId };
  },

  // ================================================================
  //  管理员：处理申诉
  // ================================================================

  async processAppeal(appealId, adminId, { status, handleResult }) {
    if (!['APPROVED', 'REJECTED'].includes(status)) {
      throw Object.assign(new Error('处理结果无效'), { statusCode: 400 });
    }

    const appeals = await ReviewModel.findAppealById(appealId);
    if (appeals.length === 0) {
      throw Object.assign(new Error('申诉不存在'), { statusCode: 404 });
    }

    const appeal = appeals[0];
    if (appeal.status !== 'PENDING') {
      throw Object.assign(new Error('该申诉已处理'), { statusCode: 409 });
    }

    // 更新申诉状态
    await ReviewModel.processAppeal(appealId, { status, handlerId: adminId, handleResult });

    // 如果申诉通过：删除评价 + 恢复信用分
    if (status === 'APPROVED') {
      const reviews = await ReviewModel.findById(appeal.review_id);
      if (reviews.length > 0) {
        const r = reviews[0];
        const scoreChange = -(STAR_SCORE_MAP[r.star] || 0);

        await ReviewModel.delete(appeal.review_id);

        // 恢复信用分
        await this._changeCredit(r.target_user_id, scoreChange, '申诉胜诉：评价删除，恢复信用分', appealId);
      }
    }

    return { appealId, status };
  },

  // ================================================================
  //  内部方法
  // ================================================================

  /**
   * 应用评价对信用分的影响
   */
  async _applyReviewScore(userId, star, punctual, communication, completion, orderId, run) {
    const users = await run('SELECT credit_score,punctuality_score,communication_score,completion_score FROM user WHERE user_id=? FOR UPDATE',[userId]);
    if (users.length === 0) return;

    const u = users[0];
    const totalChange = STAR_SCORE_MAP[star] || 0;

    // 计算三维分的变化（平均）
    const newPunctual = Math.round((u.punctuality_score + (punctual || 3)) / 2);
    const newCommunication = Math.round((u.communication_score + (communication || 3)) / 2);
    const newCompletion = Math.round((u.completion_score + (completion || 3)) / 2);

    const newTotal = Math.max(0, Math.min(1000, u.credit_score + totalChange));

    // 更新 user 表
    await run(
      `UPDATE user SET credit_score = ?, punctuality_score = ?,
         communication_score = ?, completion_score = ?
       WHERE user_id = ?`,
      [newTotal, newPunctual, newCommunication, newCompletion, userId],
    );

    // 写入信用流水
    await run(
      `INSERT INTO credit_record (user_id, change_value, reason, related_id)
       VALUES (?, ?, ?, ?)`,
      [userId, totalChange, `订单#${orderId} 获得${star}星评价`, orderId],
    );

    // 低分冻结检查
    if (newTotal < 200) {
      await run("UPDATE user SET status='FROZEN' WHERE user_id=?",[userId]);
    }
  },

  /** 信用分变动 */
  async _changeCredit(userId, changeValue, reason, relatedId = null) {
    const users = await UserModel.findById(userId);
    if (users.length === 0) return;

    const newScore = Math.max(0, Math.min(1000, users[0].credit_score + changeValue));

    await UserModel.updateCreditScore(userId, newScore);
    await query(
      `INSERT INTO credit_record (user_id, change_value, reason, related_id) VALUES (?, ?, ?, ?)`,
      [userId, changeValue, reason, relatedId],
    );

    if (newScore < 200) {
      await UserModel.setStatus(userId, 'FROZEN');
    }
  },
};

module.exports = CreditService;
