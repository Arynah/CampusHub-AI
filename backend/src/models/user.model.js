const { query } = require('../config/db');

/**
 * 用户数据访问层
 * 所有对 user 表的 SQL 操作集中在这里
 */
const UserModel = {

  // ==================== 查询 ====================

  /** 按学号查找 */
  findByStudentId(studentId) {
    return query('SELECT * FROM user WHERE student_id = ?', [studentId]);
  },

  /** 按用户ID查找 */
  findById(userId) {
    return query('SELECT * FROM user WHERE user_id = ?', [userId]);
  },

  /** 按手机号查找 */
  findByPhone(phone) {
    return query('SELECT * FROM user WHERE contact = ?', [phone]);
  },

  // ==================== 写入 ====================

  /** 创建新用户 */
  create(user) {
    return query(
      `INSERT INTO user
         (student_id, password_hash, nickname, gender, college,
          campus, dormitory, enrollment_year, contact, bio,
          credit_score, verification_status, role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        user.studentId,
        user.passwordHash,
        user.nickname,
        user.gender || null,
        user.college || null,
        user.campus || null,
        user.dormitory || null,
        user.enrollmentYear || null,
        user.contact || null,
        user.bio || null,
        user.creditScore || 600,
        user.verificationStatus || 'UNVERIFIED',
        user.role || 'USER',
        user.status || 'ACTIVE',
      ],
    );
  },

  /** 更新用户资料 */
  updateProfile(userId, data) {
    const fields = [];
    const values = [];

    const allowed = ['nickname', 'avatar', 'gender', 'college', 'campus',
      'dormitory', 'contact', 'bio'];
    for (const key of allowed) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(data[key]);
      }
    }

    if (fields.length === 0) return null;

    values.push(userId);
    return query(
      `UPDATE user SET ${fields.join(', ')} WHERE user_id = ?`,
      values,
    );
  },

  /** 更新信用分 */
  updateCreditScore(userId, score) {
    return query('UPDATE user SET credit_score = ? WHERE user_id = ?', [score, userId]);
  },

  /** 更新认证状态 */
  updateVerificationStatus(userId, status) {
    return query(
      'UPDATE user SET verification_status = ? WHERE user_id = ?',
      [status, userId],
    );
  },

  /** 更新密码 */
  updatePassword(userId, passwordHash) {
    return query(
      'UPDATE user SET password_hash = ? WHERE user_id = ?',
      [passwordHash, userId],
    );
  },

  /** 冻结/解冻用户 */
  setStatus(userId, status) {
    return query('UPDATE user SET status = ? WHERE user_id = ?', [status, userId]);
  },

  // ==================== 列表 ====================

  /** 管理员查询用户列表 */
  list({ page = 1, size = 20, keyword, status, verificationStatus }) {
    let sql = 'SELECT * FROM user WHERE 1=1';
    const values = [];

    if (keyword) {
      sql += ' AND (student_id LIKE ? OR nickname LIKE ?)';
      values.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      sql += ' AND status = ?';
      values.push(status);
    }
    if (verificationStatus) {
      sql += ' AND verification_status = ?';
      values.push(verificationStatus);
    }

    sql += ' ORDER BY create_time DESC LIMIT ? OFFSET ?';
    values.push(Number(size), (Number(page) - 1) * Number(size));

    return query(sql, values);
  },

  /** 用户总数（用于分页） */
  count({ keyword, status, verificationStatus }) {
    let sql = 'SELECT COUNT(*) AS total FROM user WHERE 1=1';
    const values = [];

    if (keyword) {
      sql += ' AND (student_id LIKE ? OR nickname LIKE ?)';
      values.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (status) {
      sql += ' AND status = ?';
      values.push(status);
    }
    if (verificationStatus) {
      sql += ' AND verification_status = ?';
      values.push(verificationStatus);
    }

    return query(sql, values);
  },
};

module.exports = UserModel;
