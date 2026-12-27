const MessageModel = require('../models/message.model');
const UserModel = require('../models/user.model');
const { containsSensitiveWord } = require('../middleware/sensitiveWordFilter');

/**
 * 消息通知服务
 */
const MessageService = {

  // ================================================================
  //  发送消息
  // ================================================================

  /**
   * 发送系统通知（供其他模块调用）
   *
   * @param {Object} data
   *   - receiverId  接收者
   *   - title       标题
   *   - content     内容
   *   - type        类型：ORDER_UPDATE / REVIEW_NOTICE / SYSTEM_NOTIFICATION
   *   - relatedId   关联实体ID
   */
  async sendSystemNotification(data) {
    const msg = {
      senderId: null,
      receiverId: data.receiverId,
      title: data.title || '系统通知',
      content: data.content,
      type: data.type || 'SYSTEM_NOTIFICATION',
      relatedId: data.relatedId || null,
    };

    const result = await MessageModel.create(msg);
    return { messageId: result.insertId };
  },

  /**
   * 发送聊天消息（用户间私信）(UR-27)
   *
   * 校验：
   *   - 内容非空
   *   - 接收者存在
   *   - 敏感词过滤
   */
  async sendChatMessage(senderId, { receiverId, content, imageUrl }) {
    if (!content && !imageUrl) {
      throw Object.assign(new Error('消息内容不能为空'), { statusCode: 400 });
    }

    // ── 接收者存在性 ──
    const users = await UserModel.findById(receiverId);
    if (users.length === 0) {
      throw Object.assign(new Error('接收者不存在'), { statusCode: 404 });
    }

    // ── 敏感词过滤 ──
    if (content) {
      const check = containsSensitiveWord(content);
      if (!check.passed) {
        throw Object.assign(
          new Error(`消息包含敏感词"${check.hitWord}"，发送失败`),
          { statusCode: 400 },
        );
      }
    }

    const result = await MessageModel.create({
      senderId,
      receiverId,
      content: content || '[图片]',
      imageUrl: imageUrl || null,
      type: 'CHAT',
    });

    return { messageId: result.insertId };
  },

  // ================================================================
  //  查询消息
  // ================================================================

  /** 查询系统通知列表 */
  async getMessages(userId, { page, size, type, isRead } = {}) {
    const [records, countResult] = await Promise.all([
      MessageModel.findByUser(userId, { page, size, type, isRead }),
      MessageModel.countByUser(userId, { type }),
    ]);

    return {
      records: records.map(formatMessage),
      total: countResult[0].total,
      page: Number(page || 1),
      size: Number(size || 20),
    };
  },

  // ================================================================
  //  未读消息
  // ================================================================

  /** 查询未读消息数 */
  async getUnreadCount(userId) {
    const [totalResult, byType] = await Promise.all([
      MessageModel.countUnread(userId),
      MessageModel.countUnreadByType(userId),
    ]);

    const breakdown = {};
    for (const row of byType) {
      breakdown[row.type] = row.cnt;
    }

    return {
      total: totalResult[0].total,
      breakdown,
    };
  },

  /** 标记全部已读 */
  async markAllAsRead(userId, type = null) {
    await MessageModel.markAllRead(userId, type);
    return true;
  },

  /** 标记单条已读 */
  async markAsRead(messageId, actor) {
    const result=await MessageModel.markRead(messageId,actor);
    if(!result.affectedRows) throw Object.assign(new Error('消息不可访问'),{statusCode:403});
    return true;
  },

  // ================================================================
  //  聊天记录
  // ================================================================

  /** 查询与某人的聊天记录 */
  async getChatHistory(userId, peerId, { page, size } = {}) {
    const records = await MessageModel.findChatHistory(userId, peerId, { page, size });

    return {
      records: records.map(formatMessage),
      page: Number(page || 1),
      size: Number(size || 50),
    };
  },

  /** 查询聊天会话列表 */
  async getChatSessions(userId) {
    return MessageModel.findChatSessions(userId);
  },
};

// ==================== 工具函数 ====================

function formatMessage(row) {
  return {
    messageId: row.message_id,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    title: row.title,
    content: row.content,
    imageUrl: row.image_url,
    type: row.type,
    isRead: row.is_read,
    relatedId: row.related_id,
    sendTime: row.send_time,
    sender: row.sender_nickname ? {
      nickname: row.sender_nickname,
      avatar: row.sender_avatar,
    } : null,
  };
}

module.exports = MessageService;
