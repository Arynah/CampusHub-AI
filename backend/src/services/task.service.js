const TaskModel = require('../models/task.model');
const UserModel = require('../models/user.model');
const OrderModel = require('../models/order.model');
const { containsSensitiveWord } = require('../middleware/sensitiveWordFilter');

/**
 * 任务服务
 * 负责需求发布、列表查询、详情查看
 */
const TaskService = {

  // ==================== 发布任务 ====================

  /**
   * 发布新任务
   *
   * 前置条件：
   *   1. 用户已实名认证（UR-03：未认证用户不能发布）
   *   2. 信用分 >= 400（UR-36）
   *   3. 标题+描述通过敏感词过滤（NFR-06）
   *   4. 分类特定字段校验
   *
   * @param {Object} data   任务数据
   * @param {number} userId 发布者ID
   * @returns {Object} { taskId }
   */
  async createTask(data, userId) {
    // ── 前置校验：用户状态 ──
    const userRows = await UserModel.findById(userId);
    if (userRows.length === 0) {
      throw Object.assign(new Error('用户不存在'), { statusCode: 404 });
    }
    const user = userRows[0];

    if (user.verification_status !== 'VERIFIED') {
      throw Object.assign(new Error('用户未认证'), { statusCode: 403 });
    }
    if (user.credit_score < 400) {
      throw Object.assign(new Error('信用分不足400，无法发布任务'), { statusCode: 403 });
    }

    if (user.status !== 'ACTIVE') {
      throw Object.assign(new Error('账号状态异常，无法发布任务'), { statusCode: 403 });
    }

    // ── 通用字段校验 ──
    if (!data.title || !data.title.trim()) {
      throw Object.assign(new Error('任务标题不能为空'), { statusCode: 400 });
    }
    if (data.title.length > 100) {
      throw Object.assign(new Error('标题不能超过100字'), { statusCode: 400 });
    }

    const validCategories = ['ERRAND', 'STUDY', 'SECOND_HAND', 'TEAM', 'OTHER'];
    if (!data.category || !validCategories.includes(data.category)) {
      throw Object.assign(
        new Error(`分类无效，可选：${validCategories.join('/')}`),
        { statusCode: 400 },
      );
    }

    if (data.genderLimit && !['NONE', 'FEMALE_ONLY', 'MALE_ONLY'].includes(data.genderLimit)) {
      throw Object.assign(new Error('性别限制参数无效'), { statusCode: 400 });
    }

    // ── 分类特定字段校验 ──
    this._validateCategoryFields(data);

    // ── 敏感词过滤（标题+描述）──
    const checkTitle = containsSensitiveWord(data.title);
    if (!checkTitle.passed) {
      throw Object.assign(
        new Error(`标题包含敏感词"${checkTitle.hitWord}"，请修改后重试`),
        { statusCode: 400 },
      );
    }

    if (data.description) {
      const checkDesc = containsSensitiveWord(data.description);
      if (!checkDesc.passed) {
        throw Object.assign(
          new Error(`描述包含敏感词"${checkDesc.hitWord}"，请修改后重试`),
          { statusCode: 400 },
        );
      }
    }

    // ── 写入数据库 ──
    const result = await TaskModel.create({
      publisherId: userId,
      title: data.title.trim(),
      description: data.description || null,
      maxAcceptors: data.maxAcceptors || 1,
      reward: data.reward || null,
      category: data.category,
      subType: data.subType || null,
      location: data.location || null,
      genderLimit: data.genderLimit || 'NONE',
      deadline: data.deadline || null,
      // 跑腿
      expressStation: data.expressStation || null,
      pickupCode: null, // Legacy input is never persisted in a public task.
      packageCount: data.packageCount || null,
      cafeteria: data.cafeteria || null,
      foodList: data.foodList || null,
      tastePreference: data.tastePreference || null,
      // 学习辅导
      courseName: data.courseName || null,
      studyMode: data.studyMode || null,
      expectedHours: data.expectedHours || null,
      hourlyRate: data.hourlyRate || null,
      // 二手交易
      itemName: data.itemName || null,
      originalPrice: data.originalPrice || null,
      sellingPrice: data.sellingPrice || null,
      itemCondition: data.itemCondition || null,
      tradeLocation: data.tradeLocation || null,
      productStatus: data.productStatus || null,
      // 组队匹配
      teamType: data.teamType || null,
      memberLimit: data.memberLimit || 2,
      joinDeadline: data.joinDeadline || null,
      joinRequirement: data.joinRequirement || null,
    });

    return { taskId: result.insertId };
  },

  /**
   * 按分类校验特定字段
   */
  _validateCategoryFields(data) {
    const { category, subType } = data;

    switch (category) {
      case 'ERRAND': {
        const validSubs = ['EXPRESS', 'MEAL', 'OTHER'];
        if (!subType || !validSubs.includes(subType)) {
          throw Object.assign(
            new Error('跑腿任务需选择子类型：EXPRESS（代取快递）、MEAL（代买饭）或 OTHER（其他）'),
            { statusCode: 400 },
          );
        }
        if (subType === 'EXPRESS') {
          if (!data.pickupCode) {
            throw Object.assign(new Error('代取快递需填写取件码'), { statusCode: 400 });
          }
        }
        if (subType === 'MEAL') {
          if (!data.foodList) {
            throw Object.assign(new Error('代买饭需填写餐品列表'), { statusCode: 400 });
          }
        }
        // 取货点（所有跑腿类型必填）
        if (!data.expressStation) {
          throw Object.assign(new Error('请填写取货点'), { statusCode: 400 });
        }
        break;
      }

      case 'STUDY': {
        if (!data.courseName) {
          throw Object.assign(new Error('学习辅导需填写课程名称'), { statusCode: 400 });
        }
        if (data.studyMode && !['ONLINE', 'OFFLINE'].includes(data.studyMode)) {
          throw Object.assign(new Error('辅导形式无效：ONLINE/OFFLINE'), { statusCode: 400 });
        }
        break;
      }

      case 'SECOND_HAND': {
        if (!data.itemName) {
          throw Object.assign(new Error('二手商品需填写名称'), { statusCode: 400 });
        }
        if (data.sellingPrice != null && data.sellingPrice < 0) {
          throw Object.assign(new Error('售价不能为负数'), { statusCode: 400 });
        }
        const validConditions = [
          'BRAND_NEW', 'NINETY_NEW', 'EIGHTY_NEW', 'SEVENTY_NEW', 'OTHER',
        ];
        if (data.itemCondition && !validConditions.includes(data.itemCondition)) {
          throw Object.assign(
            new Error(`成色无效，可选：${validConditions.join('/')}`),
            { statusCode: 400 },
          );
        }
        if (!data.tradeLocation) {
          throw Object.assign(new Error('二手商品需填写交易地点'), { statusCode: 400 });
        }
        break;
      }

      case 'TEAM': {
        const validTeamSubs = ['COMPETITION', 'GROUP_BUY', 'STUDY'];
        if (!subType || !validTeamSubs.includes(subType)) {
          throw Object.assign(
            new Error(`组队类型无效，可选：${validTeamSubs.join('/')}`),
            { statusCode: 400 },
          );
        }
        if (data.memberLimit != null) {
          const limit = Number(data.memberLimit);
          if (limit < 2 || limit > 10) {
            throw Object.assign(new Error('队伍人数限制为 2-10 人'), { statusCode: 400 });
          }
        }
        if (!data.joinDeadline) {
          throw Object.assign(new Error('组队需设置截止时间'), { statusCode: 400 });
        }
        break;
      }

      case 'OTHER':
        // 无额外校验
        break;

      default:
        break;
    }
  },

  // ==================== 任务列表 ====================

  /**
   * 查询任务列表
   *
   * @param {Object} filters      筛选条件
   * @param {Object|null} currentUser  当前登录用户（用于性别过滤和距离排序）
   */
  async queryTaskList(filters = {}, currentUser = null) {
    // 距离排序：使用当前用户的宿舍楼
    if (currentUser && currentUser.dormitory) {
      filters.userDormitory = currentUser.dormitory;
    }

    const isRecommend = filters.sortBy === 'recommend';

    // 推荐模式 → 不在 SQL 层排序，先查出全部再客户端排
    const listFilters = isRecommend
      ? { ...filters, sortBy: (currentUser?.dormitory ? 'distance' : 'time'), size: 100 }
      : filters;

    const [records, countResult] = await Promise.all([
      TaskModel.list(listFilters),
      isRecommend ? TaskModel.count({ ...filters, sortBy: undefined }) : TaskModel.count(filters),
    ]);

    // 推荐排序：分析用户历史接单，常接类别排最前
    if (isRecommend && currentUser) {
      const history = await OrderModel.findByUser(currentUser.user_id, { size: 20 });
      const completed = history.filter(o =>
        ['COMPLETED', 'PENDING_CONFIRM'].includes(o.status),
      );
      const freq = {};
      for (const o of completed) {
        const cat = o.task_category;
        if (cat) freq[cat] = (freq[cat] || 0) + 1;
      }
      const topCategory = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

      if (topCategory) {
        records.sort((a, b) => {
          const aPref = a.category === topCategory ? 0 : 1;
          const bPref = b.category === topCategory ? 0 : 1;
          return aPref - bPref;
        });
      }
    }

    return {
      records: records.map(formatTask),
      total: countResult[0]?.total || records.length,
      page: Number(filters.page || 1),
      size: Number(filters.size || 20),
    };
  },

  // ==================== 任务详情 ====================

  /**
   * 查询任务详情（含发布者信息）
   */
  async queryTaskDetail(taskId) {
    const rows = await TaskModel.findById(taskId);
    if (rows.length === 0) {
      throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
    }

    // 统计当前活跃接单人数（排除已取消）
    const orderRows = await OrderModel.findByTaskId(taskId);
    const currentAcceptors = orderRows.filter(o => o.status !== 'CANCELLED').length;

    return {
      ...formatTask(rows[0]),
      currentAcceptors,
    };
  },

  // ==================== 取消任务 ====================

  /**
   * 取消已发布的任务（发布者专用）
   *
   * - 任务状态 OPEN（无人接单）→ 直接删除任务
   * - 任务已有订单（ACCEPTED/IN_PROGRESS/PENDING_CONFIRM）
   *   → 先取消订单（处罚发布方），再删除任务
   * - 已完成/已取消/争议中的任务不可取消
   */
  async cancelTask(taskId, userId) {
    const rows = await TaskModel.findById(taskId);
    if (rows.length === 0) {
      throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
    }

    const task = rows[0];
    if (task.managed)
      throw Object.assign(new Error('请使用新版任务流程'), { statusCode: 409 });
    if (task.publisher_id !== userId) {
      throw Object.assign(new Error('只能取消自己发布的任务'), { statusCode: 403 });
    }

    // ── 状态校验 ──
    const nonCancellable = ['COMPLETED', 'CANCELLED', 'DISPUTED'];
    if (nonCancellable.includes(task.status)) {
      throw Object.assign(new Error('当前任务状态不允许取消'), { statusCode: 400 });
    }

    let creditChange = 0;
    let creditReason = '';

    // ── 如果有活跃订单，全部取消 ──
    const orderRows = await OrderModel.findByTaskId(taskId);
    const cancellableOrder = ['ACCEPTED', 'IN_PROGRESS'];
    const activeOrders = orderRows.filter(o => cancellableOrder.includes(o.status));

    // 存在不可取消的订单（PENDING_CONFIRM/COMPLETED/DISPUTED）→ 拒绝
    const stuckOrders = orderRows.filter(o => !cancellableOrder.includes(o.status) && o.status !== 'CANCELLED');
    if (stuckOrders.length > 0) {
      throw Object.assign(
        new Error('存在进行中的订单，当前状态不允许取消任务'),
        { statusCode: 400 },
      );
    }

    if (activeOrders.length > 0) {
      const OrderService = require('./order.service');
      const reasons = [];
      for (const order of activeOrders) {
        const cancelResult = await OrderService.cancelOrder(
          order.order_id,
          userId,
          '发布者取消任务',
        );
        creditChange += cancelResult.creditChange;
        if (cancelResult.creditReason) reasons.push(cancelResult.creditReason);
      }
      creditReason = reasons.join('；');
    }

    // ── 设为已取消（保留记录，不物理删除）──
    await TaskModel.updateStatus(taskId, 'CANCELLED');

    return {
      taskId,
      creditChange,
      creditReason: creditReason || null,
    };
  },

  // ==================== 删除任务 ====================

  /**
   * 删除任务（仅发布者本人可删除，且仅限 OPEN 状态）
   */
  async deleteTask(taskId, userId) {
    const rows = await TaskModel.findById(taskId);
    if (rows.length === 0) {
      throw Object.assign(new Error('任务不存在'), { statusCode: 404 });
    }

    const task = rows[0];
    if (task.managed)
      throw Object.assign(new Error('请使用新版任务流程'), { statusCode: 409 });
    if (task.publisher_id !== userId) {
      throw Object.assign(new Error('只能删除自己发布的任务'), { statusCode: 403 });
    }
    if (task.status !== 'OPEN') {
      throw Object.assign(new Error('只能删除待接单状态的任务'), { statusCode: 400 });
    }

    await TaskModel.updateStatus(taskId, 'CANCELLED');
    return true;
  },

  // ==================== 模板管理 ====================

  /** 保存任务模板 */
  async saveTemplate(data, userId) {
    if (!data.templateName || !data.category) {
      throw Object.assign(new Error('模板名称和分类不能为空'), { statusCode: 400 });
    }
    const result = await TaskModel.saveTemplate({ ...data, userId });
    return { templateId: result.insertId };
  },

  /** 获取我的模板列表 */
  async getMyTemplates(userId) {
    return TaskModel.getTemplatesByUser(userId);
  },

  /** 从模板创建任务 */
  async createFromTemplate(templateId, userId) {
    const rows = await TaskModel.getTemplateById(templateId);
    if (rows.length === 0) {
      throw Object.assign(new Error('模板不存在'), { statusCode: 404 });
    }
    if (rows[0].user_id !== userId) {
      throw Object.assign(new Error('只能使用自己的模板'), { statusCode: 403 });
    }

    return this.createTask({
      title: rows[0].title,
      description: rows[0].description,
      category: rows[0].category,
      reward: rows[0].reward,
      location: rows[0].location,
    }, userId);
  },
};

// ==================== 工具函数 ====================

/**
 * 格式化任务输出（DB 下划线命名 → JS 驼峰命名）
 */
function formatTask(row) {
  return {
    taskId: row.task_id,
    publisherId: row.publisher_id,
    title: row.title,
    description: row.description,
    maxAcceptors: row.max_acceptors || 1,
    reward: row.reward,
    category: row.category,
    subType: row.sub_type,
    location: row.location,
    genderLimit: row.gender_limit,
    status: row.status,
    publishTime: row.publish_time,
    deadline: row.deadline,
    // 跑腿
    expressStation: row.express_station,
    packageCount: row.package_count,
    cafeteria: row.cafeteria,
    foodList: row.food_list,
    tastePreference: row.taste_preference,
    // 学习辅导
    courseName: row.course_name,
    studyMode: row.study_mode,
    expectedHours: row.expected_hours,
    hourlyRate: row.hourly_rate,
    // 二手
    itemName: row.item_name,
    originalPrice: row.original_price,
    sellingPrice: row.selling_price,
    itemCondition: row.item_condition,
    tradeLocation: row.trade_location,
    productStatus: row.product_status,
    // 组队
    teamType: row.team_type,
    memberLimit: row.member_limit,
    currentMembers: row.current_members,
    joinDeadline: row.join_deadline,
    joinRequirement: row.join_requirement,
    // 发布者（列表/详情 JOIN 来的）
    publisher: row.publisher_nickname ? {
      nickname: row.publisher_nickname,
      avatar: row.publisher_avatar,
      creditScore: row.publisher_credit_score,
      gender: row.publisher_gender,
      college: row.publisher_college,
    } : undefined,
  };
}

module.exports = TaskService;
