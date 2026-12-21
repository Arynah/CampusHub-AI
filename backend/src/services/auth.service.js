const bcrypt = require('bcryptjs');
const UserModel = require('../models/user.model');
const { generateToken } = require('../middleware/auth');

/**
 * 认证服务
 * 负责本地账号登录和 JWT 生成
 */
const AuthService = {

  // ==================== 登录 ====================

  /**
   * 用户登录（学号 + 密码）
   * @returns {{ token: string, user: Object }}
   */
  async login(studentId, password) {
    if (!studentId || !password) {
      throw Object.assign(new Error('学号和密码不能为空'), { statusCode: 400 });
    }

    if (typeof studentId !== 'string' || !/^\d{9}$/.test(studentId) ||
        studentId === '000000000' || typeof password !== 'string') {
      throw Object.assign(new Error('学号或密码格式错误'), { statusCode: 400 });
    }

    // 查找用户
    const rows = await UserModel.findByStudentId(studentId);
    if (rows.length === 0) {
      throw Object.assign(new Error('学号未注册'), { statusCode: 401 });
    }

    const user = rows[0];

    // 检查账号状态
    if (user.status === 'FROZEN') {
      throw Object.assign(new Error('账号已被冻结，请联系管理员'), { statusCode: 403 });
    }
    if (user.status === 'BANNED') {
      throw Object.assign(new Error('账号已被封禁'), { statusCode: 403 });
    }

    // 验证密码
    const isMatch = bcrypt.compareSync(password, user.password_hash);
    if (!isMatch) {
      throw Object.assign(new Error('学号或密码错误'), { statusCode: 401 });
    }

    // 生成 JWT
    const token = generateToken({
      userId: user.user_id,
      studentId: user.student_id,
      role: user.role,
    });

    return {
      token,
      user: sanitizeUser(user),
    };
  },

};

// ==================== 工具函数 ====================

/**
 * 去除敏感字段，返回安全的用户对象
 */
function sanitizeUser(user) {
  return {
    userId: user.user_id,
    studentId: user.student_id,
    nickname: user.nickname,
    avatar: user.avatar,
    gender: user.gender,
    college: user.college,
    campus: user.campus,
    dormitory: user.dormitory,
    enrollmentYear: user.enrollment_year,
    contact: user.contact,
    bio: user.bio,
    creditScore: user.credit_score,
    punctualityScore: user.punctuality_score,
    communicationScore: user.communication_score,
    completionScore: user.completion_score,
    verificationStatus: user.verification_status,
    role: user.role,
    status: user.status,
    createTime: user.create_time,
  };
}

module.exports = AuthService;
module.exports.sanitizeUser = sanitizeUser;
