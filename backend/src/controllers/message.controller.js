const MessageService = require('../services/message.service');

const MessageController = {

  // GET /api/messages —— 系统通知列表
  async getMessages(req, res, next) {
    try {
      const { page, size, type, isRead } = req.query;
      const result = await MessageService.getMessages(req.user.userId, { page, size, type, isRead });
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/messages/unread —— 未读消息数
  async getUnreadCount(req, res, next) {
    try {
      const result = await MessageService.getUnreadCount(req.user.userId);
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // PUT /api/messages/read-all —— 标记全部已读
  async markAllRead(req, res, next) {
    try {
      await MessageService.markAllAsRead(req.user.userId, req.body.type);
      res.json({ code: 200, message: 'all marked read', data: null });
    } catch (err) { next(err); }
  },

  // PUT /api/messages/:messageId/read —— 标记单条已读
  async markRead(req, res, next) {
    try {
      await MessageService.markAsRead(Number(req.params.messageId), req.user.userId);
      res.json({ code: 200, message: 'marked read', data: null });
    } catch (err) { next(err); }
  },

  // ── 聊天 ──

  // POST /api/chat/send —— 发送私信
  async sendChat(req, res, next) {
    try {
      const result = await MessageService.sendChatMessage(req.user.userId, req.body);
      res.status(201).json({ code: 200, message: 'message sent', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/chat/history/:peerId —— 聊天记录
  async getChatHistory(req, res, next) {
    try {
      const { page, size } = req.query;
      const result = await MessageService.getChatHistory(
        req.user.userId, Number(req.params.peerId), { page, size },
      );
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/chat/sessions —— 聊天会话列表
  async getChatSessions(req, res, next) {
    try {
      const sessions = await MessageService.getChatSessions(req.user.userId);
      res.json({ code: 200, message: 'success', data: { records: sessions } });
    } catch (err) { next(err); }
  },
};

module.exports = MessageController;
