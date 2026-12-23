const bcrypt = require('bcryptjs');
const AuthService = require('./auth.service');
const UserModel = require('../models/user.model');

/**
 * 用户服务
 * 负责注册、资料管理、信用分等业务逻辑
 */
const UserService = {

  // ==================== 注册 ====================

  /**
   * 用户注册
   *
   * 流程：
   *   1. 校验必填字段
   *   2. 检查学号唯一性
   *   3. bcrypt 加密密码
   *   4. 生成默认昵称（如未提供）
   *   5. 插入数据库
   *
   * @param {Object} data
   *   - studentId      (必填) 学号
   *   - password       (必填) 密码，至少6位
   *   - nickname       (可选) 昵称，不填则自动生成
   *   - college        (必填) 学院
   *   - campus         (必填) 校区
   *   - enrollmentYear (必填) 入学年份
   *   - gender         (必填) 性别
   *   - dormitory      (可选) 宿舍楼
   *   - contact        (可选) 联系方式
   *   - bio            (可选) 个人简介
   * @returns {Object} 注册成功的用户信息
   */
  async register(data) {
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
    } = data;

    // ── 1. 参数校验 ──
    if (!studentId || !password) {
      throw Object.assign(new Error('学号和密码不能为空'), { statusCode: 400 });
    }

    if (typeof studentId !== 'string' || !/^\d{9}$/.test(studentId) || studentId === '000000000') {
      throw Object.assign(new Error('学号格式不正确（9位数字）'), { statusCode: 400 });
    }

    if (typeof password !== 'string' || password.length < 6) {
      throw Object.assign(new Error('密码至少6位'), { statusCode: 400 });
    }

    if (!college) {
      throw Object.assign(new Error('学院不能为空'), { statusCode: 400 });
    }

    if (!campus) {
      throw Object.assign(new Error('校区不能为空'), { statusCode: 400 });
    }

    if (!enrollmentYear || !/^\d{4}$/.test(String(enrollmentYear))) {
      throw Object.assign(new Error('入学年份格式不正确（4位数字）'), { statusCode: 400 });
    }

    if (!gender) {
      throw Object.assign(new Error('性别不能为空'), { statusCode: 400 });
    }

    // ── 2. 学号唯一性检查 ──
    const existing = await UserModel.findByStudentId(studentId);
    if (existing.length > 0) {
      throw Object.assign(new Error('该学号已注册'), { statusCode: 409 });
    }

    // ── 3. 密码加密 ──
    const passwordHash = bcrypt.hashSync(password, 10);

    // ── 4. 默认昵称（避免暴露完整学号）──
    const finalNickname = nickname || `同学${studentId.slice(-4)}`;

    // ── 5. 写入数据库（注册即认证）──
    const result = await UserModel.create({
      studentId,
      passwordHash,
      nickname: finalNickname,
      gender: gender || null,
      college,
      campus,
      dormitory: dormitory || null,
      enrollmentYear,
      contact: contact || null,
      bio: bio || null,
      creditScore: 600,
      verificationStatus: 'VERIFIED',
      role: 'USER',
      status: 'ACTIVE',
    });

    // ── 6. 返回结果 ──
    return {
      userId: result.insertId,
      studentId,
      nickname: finalNickname,
    };
  },


  // ==================== 用户资料 ====================

  /**
   * 获取用户公开信息
   */
  async getProfile(userId) {
    const rows = await UserModel.findById(userId);
    if (rows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }
    const { userId: id, nickname, avatar, college, creditScore } = AuthService.sanitizeUser(rows[0]);
    return { userId: id, nickname, avatar, college, creditScore };
  },

  /**
   * 获取当前用户完整信息（含敏感字段）
   */
  async getMyProfile(userId) {
    const rows = await UserModel.findById(userId);
    if (rows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }
    return AuthService.sanitizeUser(rows[0]);
  },

  /**
   * 更新个人资料
   */
  async updateProfile(userId, data) {
    // 过滤不允许修改的字段
    const forbidden = ['studentId', 'passwordHash', 'creditScore',
      'verificationStatus', 'role', 'status'];
    for (const key of forbidden) {
      delete data[key];
    }

    const result = await UserModel.updateProfile(userId, data);
    if (result === null) {
      throw Object.assign(new Error('没有可更新的字段'), { statusCode: 400 });
    }

    return this.getMyProfile(userId);
  },

  // ==================== 管理员功能 ====================

  /**
   * 管理员查询用户列表
   */
  async listUsers({ page, size, keyword, status, verificationStatus }) {
    const [records, countResult] = await Promise.all([
      UserModel.list({ page, size, keyword, status, verificationStatus }),
      UserModel.count({ keyword, status, verificationStatus }),
    ]);

    return {
      records: records.map(AuthService.sanitizeUser),
      total: countResult[0].total,
      page: Number(page),
      size: Number(size),
    };
  },
};

module.exports = UserService;
