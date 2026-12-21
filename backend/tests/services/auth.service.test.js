jest.mock('../../src/config/db');
const { chain, reset } = require('../helpers');
const AuthService = require('../../src/services/auth.service');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

describe('AuthService.verifySchoolIdentity', () => {
  test('有效9位学号 → 通过', async () => {
    const r = await AuthService.verifySchoolIdentity('241880001', 'test');
    expect(r.verified).toBe(true);
  });

  test('非9位 → 失败', async () => {
    expect((await AuthService.verifySchoolIdentity('12345678', 'pwd')).verified).toBe(false);
  });

  test('000000000 → 失败', async () => {
    expect((await AuthService.verifySchoolIdentity('000000000', 'pwd')).verified).toBe(false);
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

describe('AuthService.resetPassword', () => {
  test('新密码<6位', async () => {
    await expect(AuthService.resetPassword('241880001', 's', '12'))
      .rejects.toThrow('至少6位');
  });
});
