const { Router } = require('express');
const MessageController = require('../controllers/message.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// POST /api/chat/send          —— 发送私信
router.post('/send', authMiddleware, MessageController.sendChat);

// GET  /api/chat/sessions      —— 会话列表
router.get('/sessions', authMiddleware, MessageController.getChatSessions);

// GET  /api/chat/history/:peerId —— 聊天记录
router.get('/history/:peerId', authMiddleware, MessageController.getChatHistory);

module.exports = router;
