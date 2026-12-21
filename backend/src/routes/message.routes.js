const { Router } = require('express');
const MessageController = require('../controllers/message.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// GET  /api/messages            —— 系统通知列表
router.get('/', authMiddleware, MessageController.getMessages);

// GET  /api/messages/unread     —— 未读消息数
router.get('/unread', authMiddleware, MessageController.getUnreadCount);

// PUT  /api/messages/read-all   —— 全部标记已读
router.put('/read-all', authMiddleware, MessageController.markAllRead);

// PUT  /api/messages/:messageId/read —— 标记单条已读
router.put('/:messageId/read', authMiddleware, MessageController.markRead);

module.exports = router;
