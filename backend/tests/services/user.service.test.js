jest.mock('../../src/config/db');
const { chain, reset } = require('../helpers');
const UserService = require('../../src/services/user.service');

// chain 喂的是 query() 的返回值 —— SELECT 返回数组，INSERT 返回 {insertId}

describe('UserService.register', () => {
  beforeEach(() => reset());

  test('成功注册：自动生成昵称', async () => {
    chain([], { insertId: 1 });
    const r = await UserService.register({
      studentId: '241880001', password: '123456',
      college: '计算机学院', campus: '仙林校区', enrollmentYear: 2024,
    });
    expect(r.userId).toBe(1);
    expect(r.nickname).toMatch(/^同学\d{4}$/);
  });

  test('自定义昵称', async () => {
    chain([], { insertId: 2 });
    const r = await UserService.register({
      studentId: '241880002', password: '123456',
      nickname: '小明', college: '软件学院', campus: '鼓楼', enrollmentYear: 2023,
    });
    expect(r.nickname).toBe('小明');
  });

  test('学号非9位', async () => {
    await expect(UserService.register({
      studentId: '12345678', password: '123456',
      college: 'CS', campus: 'A', enrollmentYear: 2024,
    })).rejects.toThrow('9位');
  });

  test('密码不足6位', async () => {
    await expect(UserService.register({
      studentId: '241880001', password: '12',
      college: 'CS', campus: 'A', enrollmentYear: 2024,
    })).rejects.toThrow('6位');
  });

  test('学号已注册 → 409', async () => {
    chain([{ user_id: 1 }]);
    await expect(UserService.register({
      studentId: '241880001', password: '123456',
      college: 'CS', campus: 'A', enrollmentYear: 2024,
    })).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('UserService.verifyIdentity', () => {
  beforeEach(() => reset());
  test('认证成功', async () => {
    chain([{ user_id: 1 }], []);
    const r = await UserService.verifyIdentity('241880001', 'schoolPwd');
    expect(r.verified).toBe(true);
  });
  test('认证失败', async () => {
    await expect(UserService.verifyIdentity('000000000', 'xxx'))
      .rejects.toMatchObject({ statusCode: 401 });
  });
});

describe('UserService.getProfile', () => {
  beforeEach(() => reset());
  test('查询用户', async () => {
    chain([{ user_id: 1, student_id: '241880001', nickname: 'Tom',
      gender: null, college: null, campus: null, dormitory: null,
      enrollment_year: null, contact: null, bio: null, credit_score: 600,
      punctuality_score: 500, communication_score: 500, completion_score: 500,
      verification_status: 'VERIFIED', role: 'USER', status: 'ACTIVE',
      create_time: '2026-06-01', avatar: null }]);
    const u = await UserService.getProfile(1);
    expect(u.nickname).toBe('Tom');
  });
});
