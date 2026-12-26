jest.mock('../../src/config/db');
const { chain, reset } = require('../helpers');
const db = require('../../src/config/db');
const OrderService = require('../../src/services/order.service');

const VUser = { user_id:1, nickname:'Tom', credit_score:600,
  verification_status:'VERIFIED', status:'ACTIVE', gender:'男',
  college:'CS', campus:'仙林', dormitory:'15栋402' };

const OTask = { task_id:1, publisher_id:2, title:'代取', status:'OPEN', gender_limit:'NONE' };

const OOrder = (o = {}) => ({
  order_id:1, task_id:1, publisher_id:2, receiver_id:1,
  status:'ACCEPTED', publisher_confirmed:0, receiver_confirmed:0,
  receiver_arrived:0, cancel_reason:null, cancel_by:null, cancel_time:null,
  accept_time: new Date().toISOString(), finish_time:null, create_time:new Date().toISOString(),
  task_title:'代取', task_category:'ERRAND', task_description:null,
  task_reward:5, task_location:'菜鸟', task_deadline:null,
  publisher_student_id:'241880002', publisher_nickname:'Jerry',
  publisher_avatar:null, publisher_gender:'男', publisher_dormitory:'18栋',
  receiver_student_id:'241880001', receiver_nickname:'Tom',
  receiver_avatar:null, receiver_gender:'男', receiver_dormitory:'15栋',
  ...o,
});

// 在 chain 之后追加更多 execute mock
function then(...rows) {
  const pool = db._getPool();
  for (const r of rows) pool.execute.mockResolvedValueOnce([r, []]);
}

describe('OrderService.acceptTask', () => {
  beforeEach(() => reset());

  test('成功接单', async () => {
    chain([VUser], [OTask], [OTask], [{ cnt: 0 }], [{ cnt: 0 }],
      { insertId: 1 }, { affectedRows: 1 }, { insertId: 2 });
    const r = await OrderService.acceptTask(1, 3);
    expect(r.orderId).toBe(1);
    expect(r.status).toBe('ACCEPTED');
  });

  test('接自己的 → 400', async () => {
    chain([{...VUser, user_id:2 }], [{...OTask, publisher_id:2 }]);
    await expect(OrderService.acceptTask(1, 2)).rejects.toMatchObject({ statusCode: 400 });
  });

  test('已被接 → 409', async () => {
    const full = { ...OTask, status: 'IN_PROGRESS', max_acceptors: 1 };
    chain([VUser], [full], [full], [{ cnt: 1 }]);
    await expect(OrderService.acceptTask(1, 3)).rejects.toMatchObject({ statusCode: 409 });
  });

  test('有空位但本人已接 → 409', async () => {
    const task = { ...OTask, max_acceptors: 2 };
    chain([VUser], [task], [task], [{ cnt: 1 }], [{ cnt: 1 }]);
    await expect(OrderService.acceptTask(1, 3)).rejects.toMatchObject({ statusCode: 409 });
  });

  test('信用分不足 → 403', async () => {
    chain([{...VUser, credit_score:350 }]);
    await expect(OrderService.acceptTask(1, 3)).rejects.toMatchObject({ statusCode: 403 });
  });

  test('未认证 → 403', async () => {
    chain([{...VUser, verification_status:'UNVERIFIED' }]);
    await expect(OrderService.acceptTask(1, 3)).rejects.toMatchObject({ statusCode: 403 });
  });

  test('仅限女生 → 男生被拒', async () => {
    chain([VUser], [{...OTask, gender_limit:'FEMALE_ONLY' }]);
    await expect(OrderService.acceptTask(1, 3)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('OrderService.cancelOrder', () => {
  beforeEach(() => reset());

  test('5分钟内取消 → 无扣分', async () => {
    chain([OOrder({
      accept_time: new Date(Date.now() - 5*60*1000).toISOString(),
    })]);
    then({ affectedRows:1 }, { affectedRows:1 });
    const r = await OrderService.cancelOrder(1, 1, '来不及');
    expect(r.creditChange).toBe(0);
  });

  test('15分钟后取消 → 扣20', async () => {
    chain([OOrder({
      accept_time: new Date(Date.now() - 15*60*1000).toISOString(),
    })]);
    then({ affectedRows:1 }, { affectedRows:1 }, [VUser], { affectedRows:1 }, { insertId:1 });
    const r = await OrderService.cancelOrder(1, 1, '来不及');
    expect(r.creditChange).toBe(-20);
  });

  test('发布方到后取消 → 扣30', async () => {
    chain([OOrder({ status:'IN_PROGRESS', publisher_id:2, receiver_arrived:1 })]);
    then({ affectedRows:1 }, { affectedRows:1 },
      [{...VUser, user_id:2}], { affectedRows:1 }, { insertId:1 });
    const r = await OrderService.cancelOrder(1, 2, '不需要了');
    expect(r.creditChange).toBe(-30);
  });

  test('无权取消 → 403', async () => {
    chain([OOrder({ publisher_id:2, receiver_id:3 })]);
    await expect(OrderService.cancelOrder(1, 1)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('OrderService.completeOrder', () => {
  beforeEach(() => reset());

  test('接单方点完成 → PENDING_CONFIRM', async () => {
    chain([OOrder({ status:'IN_PROGRESS' })]);
    then({ affectedRows:1 });
    const r = await OrderService.completeOrder(1, 1);
    expect(r.status).toBe('PENDING_CONFIRM');
  });

  test('发布方确认 → COMPLETED', async () => {
    chain([OOrder({ status:'PENDING_CONFIRM', publisher_id:2, receiver_confirmed:1 })]);
    then({ affectedRows:1 }, { affectedRows:1 });
    const r = await OrderService.completeOrder(1, 2);
    expect(r.status).toBe('COMPLETED');
  });

  test('接单方未确认 → 400', async () => {
    chain([OOrder({ status:'IN_PROGRESS', publisher_id:2, receiver_confirmed:0 })]);
    await expect(OrderService.completeOrder(1, 2)).rejects.toThrow('接单方先确认完成');
  });
});

describe('OrderService.getOrderDetail', () => {
  beforeEach(() => reset());
  test('含双方信息', async () => {
    chain([OOrder()]);
    const o = await OrderService.getOrderDetail(1, 1);
    expect(o.task.title).toBe('代取');
    expect(o.publisher.nickname).toBe('Jerry');
  });
});

describe('OrderService.getOrderHistory', () => {
  beforeEach(() => reset());
  test('分页', async () => {
    chain([], [{ total:0 }]);
    expect((await OrderService.getOrderHistory(1, {})).total).toBe(0);
  });
});

describe('信用分联动', () => {
  beforeEach(() => reset());
  test('扣后<200 → 冻结', async () => {
    chain([OOrder({
      accept_time: new Date(Date.now() - 15*60*1000).toISOString(),
    })]);
    then({ affectedRows:1 }, { affectedRows:1 },
      [{...VUser, credit_score:190}], { affectedRows:1 }, { insertId:1 },
      { affectedRows:1 });
    const r = await OrderService.cancelOrder(1, 1, '来不及');
    expect(r.creditChange).toBe(-20);
  });
});
