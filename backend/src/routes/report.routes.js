const { Router } = require('express');
const AdminController = require('../controllers/admin.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// POST /api/reports —— 用户提交举报（UR-39）
router.post('/', authMiddleware, AdminController.submitReport);

module.exports = router;
