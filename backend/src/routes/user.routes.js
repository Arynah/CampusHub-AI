const { Router } = require('express');
const UserController = require('../controllers/user.controller');
const CreditController = require('../controllers/credit.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// POST /api/users/register        —— 用户注册（无需登录）
router.post('/register', UserController.register);


// GET  /api/users/profile         —— 获取当前用户信息（需登录）
router.get('/profile', authMiddleware, UserController.getMyProfile);

// PUT  /api/users/profile         —— 更新个人资料（需登录）
router.put('/profile', authMiddleware, UserController.updateProfile);

// GET  /api/users/:userId/credit   —— 查询用户信用分
router.get('/:userId/credit', CreditController.getUserCredit);

// GET  /api/users/:userId/reviews  —— 查询用户评价列表
router.get('/:userId/reviews', CreditController.getUserReviews);

// GET  /api/users/:userId          —— 查看指定用户公开信息
router.get('/:userId', UserController.getProfile);

module.exports = router;
