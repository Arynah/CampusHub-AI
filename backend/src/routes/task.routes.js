const { Router } = require('express');
const TaskController = require('../controllers/task.controller');
const { authMiddleware, softAuthMiddleware } = require('../middleware/auth');
const { taskPublishLimiter } = require('../middleware/rateLimiter');

const router = Router();

// POST   /api/tasks                        —— 发布任务（需登录 + 限流）
router.post('/', authMiddleware, taskPublishLimiter, TaskController.createTask);

// GET    /api/tasks                        —— 任务列表（登录可选，有 Token 则个性化排序）
router.get('/', softAuthMiddleware, TaskController.listTasks);

// GET    /api/tasks/templates              —— 我的模板列表（需登录）
router.get('/templates', authMiddleware, TaskController.getMyTemplates);

// POST   /api/tasks/templates               —— 保存模板（需登录）
router.post('/templates', authMiddleware, TaskController.saveTemplate);

// POST   /api/tasks/templates/:templateId/publish —— 从模板发布（需登录）
router.post('/templates/:templateId/publish', authMiddleware, TaskController.publishFromTemplate);

// POST   /api/tasks/:taskId/accept         —— 接单（需登录）
router.post('/:taskId/accept', authMiddleware, require('../controllers/order.controller').acceptTask);

// GET    /api/tasks/:taskId                —— 任务详情
router.get('/:taskId', TaskController.getTaskDetail);

// DELETE /api/tasks/:taskId                —— 删除任务（需登录）
router.delete('/:taskId', authMiddleware, TaskController.deleteTask);

// POST   /api/tasks/:taskId/cancel         —— 取消任务（发布者，无论是否已接单）
router.post('/:taskId/cancel', authMiddleware, TaskController.cancelTask);

module.exports = router;
