const AuthService = require('../services/auth.service');

/**
 * 认证控制器
 * 路由 → 校验参数 → 调用 Service → 返回统一响应
 */
const AuthController = {

  // POST /api/auth/login
  // 用户登录
  async login(req, res, next) {
    try {
      const { studentId, password } = req.body;

      const result = await AuthService.login(studentId, password);

      res.json({
        code: 200,
        message: 'login success',
        data: {
          token: result.token,
          user: result.user,
        },
      });
    } catch (err) {
      next(err);
    }
  },

};

module.exports = AuthController;
