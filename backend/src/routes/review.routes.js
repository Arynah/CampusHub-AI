const { Router } = require('express');
const CreditController = require('../controllers/credit.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// POST /api/reviews —— 提交评价
router.post('/', authMiddleware, CreditController.submitReview);

module.exports = router;
