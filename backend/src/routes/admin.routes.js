const { Router } = require('express');
const AdminController = require('../controllers/admin.controller');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = Router();

// POST  /api/admin/login                              —— 管理员登录
router.post('/login', AdminController.login);

// GET   /api/admin/users                               —— 用户列表
router.get('/users', authMiddleware, adminMiddleware, AdminController.listUsers);

// PUT   /api/admin/users/:userId/status                —— 封禁/解封
router.put('/users/:userId/status', authMiddleware, adminMiddleware, AdminController.setUserStatus);

// PUT   /api/admin/users/:userId/credit                —— 调整信用分
router.put('/users/:userId/credit', authMiddleware, adminMiddleware, AdminController.adjustCredit);

// DELETE /api/admin/tasks/:taskId                      —— 删除违规任务
router.delete('/tasks/:taskId', authMiddleware, adminMiddleware, AdminController.deleteTask);

// GET   /api/admin/reports                              —— 举报列表
router.get('/reports', authMiddleware, adminMiddleware, AdminController.listReports);

// PUT   /api/admin/reports/:reportId                    —— 处理举报
router.put('/reports/:reportId', authMiddleware, adminMiddleware, AdminController.processReport);

// POST  /api/admin/orders/:orderId/arbitrate            —— 纠纷仲裁
router.post('/orders/:orderId/arbitrate', authMiddleware, adminMiddleware, AdminController.arbitrateDispute);

// GET   /api/admin/dashboard                            —— 数据看板
router.get('/dashboard', authMiddleware, adminMiddleware, AdminController.getDashboard);

module.exports = router;
