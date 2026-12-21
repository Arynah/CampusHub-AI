const UserService = require('../services/user.service');

/**
 * 用户控制器
 * 路由 → 校验参数 → 调用 Service → 返回统一响应
 */
const UserController = {

  // POST /api/users/register
  // 用户注册
  async register(req, res, next) {
    try {
      const {
        studentId,
        password,
        nickname,
        college,
        campus,
        enrollmentYear,
        gender,
        dormitory,
        contact,
        bio,
      } = req.body;

      const result = await UserService.register({
        studentId,
        password,
        nickname,
        college,
        campus,
        enrollmentYear,
        gender,
        dormitory,
        contact,
        bio,
      });

      res.status(201).json({
        code: 200,
        message: 'register success',
        data: {
          userId: result.userId,
          studentId: result.studentId,
          nickname: result.nickname,
        },
      });
    } catch (err) {
      next(err);
    }
  },


  // GET /api/users/profile
  // 获取当前登录用户信息（需JWT）
  async getMyProfile(req, res, next) {
    try {
      const user = await UserService.getMyProfile(req.user.userId);

      res.json({
        code: 200,
        message: 'success',
        data: user,
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/users/:userId
  // 获取指定用户的公开信息
  async getProfile(req, res, next) {
    try {
      const user = await UserService.getProfile(Number(req.params.userId));

      res.json({
        code: 200,
        message: 'success',
        data: user,
      });
    } catch (err) {
      next(err);
    }
  },

  // PUT /api/users/profile
  // 更新个人资料
  async updateProfile(req, res, next) {
    try {
      const user = await UserService.updateProfile(req.user.userId, req.body);

      res.json({
        code: 200,
        message: 'profile updated',
        data: user,
      });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = UserController;
