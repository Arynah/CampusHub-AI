jest.mock('../../src/config/db');
const { chain, reset } = require('../helpers');
const AuthService = require('../../src/services/auth.service');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// 教师归档不再提供校方校验或重置密码。覆盖现行登录入口的身份边界。
describe('AuthService.login 身份格式', () => {
  beforeEach(reset);
  test('有效9位学号进入本地账号校验', async () => {
    chain([]);
    await expect(AuthService.login('241880001', 'test')).rejects.toMatchObject({ statusCode: 401 });
    expect(require('../../src/config/db')._getPool().execute)
      .toHaveBeenCalledWith(expect.stringContaining('student_id'), ['241880001']);
  });

  test.each(['12345678', '000000000'])('非法学号 %s → 400', async studentId => {
    await expect(AuthService.login(studentId, 'test')).rejects.toMatchObject({ statusCode: 400 });
    expect(require('../../src/config/db')._getPool().execute).not.toHaveBeenCalled();
  });
});

describe('AuthService.login', () => {
  beforeEach(() => reset());

  test('登录成功 → token + 脱敏', async () => {
    chain([{
      user_id: 1, student_id: '241880001', password_hash: bcrypt.hashSync('123456', 10),
      nickname: 'Tom', avatar: null, gender: null, college: null, campus: null,
      dormitory: null, enrollment_year: null, contact: null, bio: null,
      credit_score: 600, punctuality_score: 500, communication_score: 500,
      completion_score: 500, verification_status: 'VERIFIED', role: 'USER',
      status: 'ACTIVE', create_time: '2026-06-01',
    }]);
    const r = await AuthService.login('241880001', '123456');
    expect(r.token).toBeDefined();
    expect(r.user.studentId).toBe('241880001');
  });

  test('未注册 → 401', async () => {
    chain([]);
    await expect(AuthService.login('241880001', '123456'))
      .rejects.toMatchObject({ statusCode: 401 });
  });

  test('密码错误 → 401', async () => {
    chain([{
      user_id: 1, student_id: '241880001', password_hash: bcrypt.hashSync('correct', 10),
      nickname: 'T', avatar: null, gender: null, college: null, campus: null,
      dormitory: null, enrollment_year: null, contact: null, bio: null,
      credit_score: 600, punctuality_score: 500, communication_score: 500,
      completion_score: 500, verification_status: 'VERIFIED', role: 'USER',
      status: 'ACTIVE', create_time: '2026-06-01',
    }]);
    await expect(AuthService.login('241880001', 'wrong'))
      .rejects.toMatchObject({ statusCode: 401 });
  });

  test('冻结 → 403', async () => {
    chain([{
      user_id: 1, student_id: '241880001', password_hash: bcrypt.hashSync('123456', 10),
      nickname: 'T', avatar: null, gender: null, college: null, campus: null,
      dormitory: null, enrollment_year: null, contact: null, bio: null,
      credit_score: 600, punctuality_score: 500, communication_score: 500,
      completion_score: 500, verification_status: 'VERIFIED', role: 'USER',
      status: 'FROZEN', create_time: '2026-06-01',
    }]);
    await expect(AuthService.login('241880001', '123456'))
      .rejects.toMatchObject({ statusCode: 403 });
  });

  test('Token 含正确 payload', async () => {
    chain([{
      user_id: 42, student_id: '241880042', password_hash: bcrypt.hashSync('pwd', 10),
      nickname: 'T', avatar: null, gender: null, college: null, campus: null,
      dormitory: null, enrollment_year: null, contact: null, bio: null,
      credit_score: 600, punctuality_score: 500, communication_score: 500,
      completion_score: 500, verification_status: 'VERIFIED', role: 'USER',
      status: 'ACTIVE', create_time: '2026-06-01',
    }]);
    const r = await AuthService.login('241880042', 'pwd');
    const d = jwt.verify(r.token, 'test-secret-key');
    expect(d.userId).toBe(42);
    expect(d.studentId).toBe('241880042');
    expect(d.role).toBe('USER');
  });
});

describe('当前设置密码入口', () => {
  test('新密码<6位', async () => {
    const UserService = require('../../src/services/user.service');
    await expect(UserService.register({ studentId: '241880001', password: '12' }))
      .rejects.toThrow('至少6位');
  });
});
