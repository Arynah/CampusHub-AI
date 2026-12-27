const { query } = require('../config/db');

/**
 * 消息数据访问层
 */
const MessageModel = {

  // ==================== 写入 ====================

  /** 发送消息（系统通知 / 聊天） */
  create(msg) {
    return query(
      `INSERT INTO message
         (sender_id, receiver_id, title, content, image_url, type, related_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        msg.senderId || null, msg.receiverId, msg.title || null,
        msg.content, msg.imageUrl || null, msg.type, msg.relatedId || null,
      ],
    );
  },

  // ==================== 查询 ====================

  /** 查询用户的消息列表（含聊天消息） */
  findByUser(userId, { page = 1, size = 20, type, isRead } = {}) {
    let sql = `SELECT m.*, u.nickname AS sender_nickname, u.avatar AS sender_avatar
               FROM message m
               LEFT JOIN user u ON m.sender_id = u.user_id
               WHERE m.receiver_id = ?`;
    const values = [userId];

    if (type)  { sql += ' AND m.type = ?'; values.push(type); }
    if (isRead !== undefined) {
      sql += ' AND m.is_read = ?'; values.push(isRead);
    }

    sql += ' ORDER BY m.send_time DESC LIMIT ? OFFSET ?';
    values.push(Number(size), (Number(page) - 1) * Number(size));
    return query(sql, values);
  },

  /** 查询聊天记录（两人之间的对话） */
  findChatHistory(userId, peerId, { page = 1, size = 50 } = {}) {
    return query(
      `SELECT m.*, u.nickname AS sender_nickname, u.avatar AS sender_avatar
       FROM message m
       LEFT JOIN user u ON m.sender_id = u.user_id
       WHERE m.type = 'CHAT'
         AND ((m.sender_id = ? AND m.receiver_id = ?)
           OR (m.sender_id = ? AND m.receiver_id = ?))
       ORDER BY m.send_time DESC LIMIT ? OFFSET ?`,
      [userId, peerId, peerId, userId, Number(size), (Number(page) - 1) * Number(size)],
    );
  },

  /** 查询聊天会话列表（最近联系过的人） */
  findChatSessions(userId) {
    return query(
      `SELECT
         CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END AS peer_id,
         u.nickname AS peer_nickname,
         u.avatar AS peer_avatar,
         MAX(m.send_time) AS last_time,
         (SELECT content FROM message
          WHERE type = 'CHAT'
            AND ((sender_id = ? AND receiver_id = peer_id)
              OR (sender_id = peer_id AND receiver_id = ?))
          ORDER BY send_time DESC LIMIT 1) AS last_content
       FROM message m
       JOIN user u ON u.user_id = CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END
       WHERE m.type = 'CHAT' AND (? = m.sender_id OR ? = m.receiver_id)
       GROUP BY peer_id, u.nickname, u.avatar
       ORDER BY last_time DESC`,
      [userId, userId, userId, userId, userId, userId],
    );
  },

  /** 未读消息数 */
  countUnread(userId) {
    return query(
      'SELECT COUNT(*) AS total FROM message WHERE receiver_id = ? AND is_read = 0',
      [userId],
    );
  },

  /** 按类型统计未读 */
  countUnreadByType(userId) {
    return query(
      `SELECT type, COUNT(*) AS cnt FROM message
       WHERE receiver_id = ? AND is_read = 0
       GROUP BY type`,
      [userId],
    );
  },

  /** 消息计数 */
  countByUser(userId, { type } = {}) {
    let sql = `SELECT COUNT(*) AS total FROM message WHERE receiver_id = ?`;
    const values = [userId];
    if (type) { sql += ' AND type = ?'; values.push(type); }
    return query(sql, values);
  },

  // ==================== 更新 ====================

  /** 标记单条已读 */
  markRead(messageId, actor) {
    return query('UPDATE message SET is_read = 1 WHERE message_id = ? AND receiver_id = ?', [messageId,actor]);
  },

  /** 标记所有未读为已读 */
  markAllRead(userId, type = null) {
    let sql = 'UPDATE message SET is_read = 1 WHERE receiver_id = ? AND is_read = 0';
    const values = [userId];
    if (type) { sql += ' AND type = ?'; values.push(type); }
    return query(sql, values);
  },
};

module.exports = MessageModel;
