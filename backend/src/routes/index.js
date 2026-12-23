const { Router } = require('express');

const router = Router();

// ==================== 健康检查 ====================
router.get('/ping', (req, res) => {
  res.json({ code: 200, message: 'pong', data: null });
});

// ==================== 模块路由 ====================
router.use('/v1',          require('./v1.routes'));
router.use('/auth',        require('./auth.routes'));
router.use('/users',       require('./user.routes'));
router.use('/tasks',       require('./task.routes'));
router.use('/orders',      require('./order.routes'));
router.use('/reviews',     require('./review.routes'));
router.use('/appeals',     require('./appeal.routes'));
router.use('/messages',    require('./message.routes'));
router.use('/chat',        require('./chat.routes'));
router.use('/match',       require('./match.routes'));
router.use('/reports',     require('./report.routes'));
router.use('/admin',       require('./admin.routes'));

module.exports = router;
