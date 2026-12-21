const { Router } = require('express');
const OrderController = require('../controllers/order.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// ── 接单路由挂载到 tasks 下 ──
// 在 task.routes.js 中：router.use('/:taskId/accept', ...) → 实际路径 /api/tasks/:taskId/accept

// GET    /api/orders/pending-review      —— 待评价订单（必须在 /:orderId 之前）
router.get('/pending-review', authMiddleware, OrderController.getPendingReviews);

// GET    /api/orders/history              —— 订单历史（必须在 /:orderId 之前）
router.get('/history', authMiddleware, OrderController.getOrderHistory);

// POST   /api/orders/:orderId/cancel      —— 取消订单
router.post('/:orderId/cancel', authMiddleware, OrderController.cancelOrder);

// POST   /api/orders/:orderId/complete    —— 确认完成
router.post('/:orderId/complete', authMiddleware, OrderController.completeOrder);

// GET    /api/orders/:orderId             —— 订单详情
router.get('/:orderId', authMiddleware, OrderController.getOrderDetail);

module.exports = router;
