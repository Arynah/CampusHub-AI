const TaskModel = require('../models/task.model');
const UserModel = require('../models/user.model');
const OrderModel = require('../models/order.model');

/**
 * 推荐策略 —— 策略模式（P3 设计）
 *
 * 每种策略实现 recommend(userId) → 排序后的任务列表
 */
const strategies = {

  /**
   * 距离优先：同宿舍楼 > 同校区 > 发布时间
   */
  async distance(userId) {
    const user = (await UserModel.findById(userId))[0];
    if (!user || !user.dormitory) return time(userId);

    const rows = await TaskModel.list({
      status: 'OPEN', size: 50,
      userDormitory: user.dormitory,
      sortBy: 'distance',
    });
    return rows;
  },

  /**
   * 时间优先：最新发布
   */
  async time(userId) {
    return TaskModel.list({ status: 'OPEN', size: 50, sortBy: 'time' });
  },

  /**
   * 信用优先：发布者信用分从高到低
   */
  async credit(userId) {
    return TaskModel.list({ status: 'OPEN', size: 50, sortBy: 'credit' });
  },

  /**
   * 推荐：根据用户历史接单类别，优先展示常接类别，其他类别也显示
   */
  async recommend(userId) {
    const user = (await UserModel.findById(userId))[0];

    // 查询用户最近接单的类别偏好
    const history = await OrderModel.findByUser(userId, { size: 20 });
    const completed = history.filter(o =>
      ['COMPLETED', 'PENDING_CONFIRM'].includes(o.status),
    );

    // 统计最常接的分类
    const freq = {};
    for (const o of completed) {
      const cat = o.task_category;
      if (cat) freq[cat] = (freq[cat] || 0) + 1;
    }
    const topCategory = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

    // 获取全部 OPEN 任务
    const allTasks = await TaskModel.list({
      status: 'OPEN', size: 100,
      userDormitory: user?.dormitory || null,
      sortBy: user?.dormitory ? 'distance' : 'time',
    });

    // 有偏好类别 → 将该类任务排到最前面
    if (topCategory) {
      allTasks.sort((a, b) => {
        const aPref = a.category === topCategory ? 0 : 1;
        const bPref = b.category === topCategory ? 0 : 1;
        return aPref - bPref;
      });
    }

    return allTasks;
  },
};

/**
 * 推荐服务
 */
const MatchService = {

  /**
   * 根据策略推荐任务
   *
   * @param {number} userId
   * @param {string} strategy  'distance' | 'time' | 'credit' | 'history'
   */
  async recommend(userId, strategy = 'distance') {
    const userRows = await UserModel.findById(userId);
    if (userRows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }

    const fn = strategies[strategy] || strategies.distance;
    const tasks = await fn(userId);

    return {
      strategy,
      records: tasks.map(formatForRecommend),
    };
  },

  /**
   * 获取所有可用策略
   */
  getAvailableStrategies() {
    return Object.keys(strategies).map(key => ({
      key,
      label: { recommend: '推荐', distance: '距离优先', time: '最新发布', credit: '信用优先' }[key],
    }));
  },
};

function formatForRecommend(row) {
  return {
    taskId: row.task_id,
    title: row.title,
    category: row.category,
    reward: row.reward,
    location: row.location,
    status: row.status,
    publishTime: row.publish_time,
    genderLimit: row.gender_limit,
    publisher: {
      nickname: row.publisher_nickname,
      avatar: row.publisher_avatar,
      creditScore: row.publisher_credit_score,
      dormitory: row.publisher_dormitory,
    },
  };
}

module.exports = MatchService;
