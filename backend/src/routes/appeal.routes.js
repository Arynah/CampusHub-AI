const { Router } = require('express');
const CreditController = require('../controllers/credit.controller');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const router = Router();

// POST /api/appeals —— 发起申诉
router.post('/', authMiddleware, CreditController.submitAppeal);

// PUT /api/admin/appeals/:appealId —— 管理员处理申诉
router.put('/:appealId', authMiddleware, adminMiddleware, CreditController.processAppeal);

module.exports = router;
