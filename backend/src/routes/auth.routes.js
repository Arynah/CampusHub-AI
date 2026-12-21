const { Router } = require('express');
const AuthController = require('../controllers/auth.controller');
const { loginLimiter } = require('../middleware/rateLimiter');

const router = Router();

// POST /api/auth/login     —— 用户登录
router.post('/login', loginLimiter, AuthController.login);

module.exports = router;
