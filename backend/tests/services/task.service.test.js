jest.mock('../../src/config/db');
const { chain, reset } = require('../helpers');
const TaskService = require('../../src/services/task.service');

const VUser = { user_id: 1, nickname: 'Tom', credit_score: 600,
  verification_status: 'VERIFIED', status: 'ACTIVE', gender: '男',
  college: 'CS', campus: '仙林', dormitory: '15栋402' };

describe('TaskService.createTask', () => {
  beforeEach(() => reset());

  test.each([
    ['ERRAND', { subType: 'EXPRESS', expressStation: '菜鸟', pickupCode: '1-2-3456' }],
    ['ERRAND_MEAL', { category: 'ERRAND', subType: 'MEAL', expressStation: '五食堂', cafeteria: '五食堂', foodList: '饭' }],
    ['STUDY', { courseName: '数据结构' }],
    ['SECOND_HAND', { itemName: '书', tradeLocation: '图书馆' }],
    ['TEAM', { subType: 'COMPETITION', joinDeadline: '2026-07-01' }],
    ['OTHER', {}],
  ])('%s', async (_cat, extra) => {
    const data = { title: 'test', category: _cat, ...extra };
    chain([VUser], { insertId: 10 });
    const r = await TaskService.createTask(data, 1);
    expect(r.taskId).toBe(10);
  });

  test('未认证 → 403', async () => {
    chain([{ ...VUser, verification_status: 'UNVERIFIED' }]);
    await expect(TaskService.createTask({ title:'t', category:'OTHER' }, 1))
      .rejects.toMatchObject({ statusCode: 403 });
  });

  test('信用分<400 → 403', async () => {
    chain([{ ...VUser, credit_score: 350 }]);
    await expect(TaskService.createTask({ title:'t', category:'OTHER' }, 1))
      .rejects.toMatchObject({ statusCode: 403 });
  });

  test('标题空 → 400', async () => {
    chain([VUser]);
    await expect(TaskService.createTask({ title:'', category:'OTHER' }, 1)).rejects.toThrow();
  });

  test.each([
    ['ERRAND 缺子类型', { title:'t', category:'ERRAND' }],
    ['EXPRESS 缺取件码', { title:'t', category:'ERRAND', subType:'EXPRESS', expressStation:'a' }],
    ['STUDY 缺课程名', { title:'t', category:'STUDY' }],
    ['SECOND_HAND 缺地点', { title:'t', category:'SECOND_HAND', itemName:'a' }],
    ['TEAM 人数超限', { title:'t', category:'TEAM', subType:'COMPETITION', joinDeadline:'2026-07-01', memberLimit:15 }],
  ])('%s → 400', async (_l, data) => {
    chain([VUser]);
    await expect(TaskService.createTask(data, 1)).rejects.toMatchObject({ statusCode: 400 });
  });

  test('敏感词', async () => {
    chain([VUser]);
    await expect(TaskService.createTask({ title:'代写论文', category:'OTHER' }, 1))
      .rejects.toThrow('敏感词');
  });
});

describe('TaskService.queryTaskList', () => {
  beforeEach(() => reset());
  test('空列表', async () => {
    chain([], [{ total: 0 }]);
    const r = await TaskService.queryTaskList();
    expect(r.total).toBe(0);
  });
});

describe('TaskService.queryTaskDetail', () => {
  beforeEach(() => reset());
  test('含发布者', async () => {
    chain([{
      task_id:1, publisher_id:2, title:'代取', description:null, reward:5,
      category:'ERRAND', sub_type:'EXPRESS', location:'菜鸟', gender_limit:'NONE',
      status:'OPEN', publish_time:'2026-06-01', deadline:null,
      express_station:'菜鸟', pickup_code:'1-2-3456', package_count:1,
      cafeteria:null, food_list:null, taste_preference:null,
      course_name:null, study_mode:null, expected_hours:null, hourly_rate:null,
      item_name:null, original_price:null, selling_price:null,
      item_condition:null, trade_location:null, product_status:null,
      team_type:null, member_limit:null, current_members:null,
      join_deadline:null, join_requirement:null,
      publisher_student_id:'241880001', publisher_nickname:'Tom',
      publisher_avatar:null, publisher_credit_score:600,
      publisher_gender:'男', publisher_college:'CS', publisher_dormitory:'15栋',
    }], [{ status: "CANCELLED" }, { status: "ACCEPTED" }]);
    const t = await TaskService.queryTaskDetail(1);
    expect(t.currentAcceptors).toBe(1);
    expect(t).not.toHaveProperty('pickupCode');
    expect(t.publisher).not.toHaveProperty('studentId');
    expect(t.publisher.nickname).toBe('Tom');
  });
});

describe('TaskService.deleteTask', () => {
  beforeEach(() => reset());
  test('发布者删OPEN', async () => {
    chain([{ task_id:1, publisher_id:1, status:'OPEN' }], []);
    expect(await TaskService.deleteTask(1, 1)).toBe(true);
  });
  test('非发布者', async () => {
    chain([{ task_id:1, publisher_id:2, status:'OPEN' }]);
    await expect(TaskService.deleteTask(1, 1)).rejects.toMatchObject({ statusCode: 403 });
  });
});
