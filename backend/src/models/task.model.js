const { query } = require('../config/db');

/**
 * 任务数据访问层
 */
const TaskModel = {

  // ==================== 查询 ====================

  /** 按ID查任务（JOIN 发布者信息） */
  async findById(taskId) {
    const sql = `
      SELECT
        t.*, EXISTS(SELECT 1 FROM ai_flow f WHERE f.task_id=t.task_id) AS managed,
        u.student_id   AS publisher_student_id,
        u.nickname     AS publisher_nickname,
        u.avatar       AS publisher_avatar,
        u.credit_score AS publisher_credit_score,
        u.gender       AS publisher_gender,
        u.college      AS publisher_college
      FROM task t
      JOIN user u ON t.publisher_id = u.user_id
      WHERE t.task_id = ?
    `;
    return query(sql, [taskId]);
  },

  /** 按发布者ID查任务列表 */
  findByPublisher(publisherId, { page = 1, size = 20 }) {
    return query(
      `SELECT * FROM task WHERE publisher_id = ?
       ORDER BY publish_time DESC LIMIT ? OFFSET ?`,
      [publisherId, Number(size), (Number(page) - 1) * Number(size)],
    );
  },

  listOpenSummaries(publisherId) {
    const mine = publisherId !== null;
    return query(
      `SELECT t.task_id AS taskId, title, COALESCE(f.phase,'OPEN') AS phase, COALESCE(f.version,1) AS version
       FROM task t LEFT JOIN ai_flow f ON f.task_id=t.task_id WHERE ${mine ? `(t.publisher_id=? OR f.selected_helper_id=?
         OR (f.order_id IS NULL AND f.phase!='CANCELLED' AND (
           EXISTS(SELECT 1 FROM ai_invitation i WHERE i.task_id=t.task_id AND i.helper_id=? AND i.state='PENDING')
           OR EXISTS(SELECT 1 FROM ai_response r WHERE r.task_id=t.task_id AND r.helper_id=?))))`
         : "t.status='OPEN' AND (f.phase IS NULL OR f.phase='OPEN')"}
       ORDER BY publish_time DESC, t.task_id DESC`,
      mine ? Array(4).fill(publisherId) : [],
    );
  },

  // ==================== 列表查询（多条件 + 排序） ====================

  /**
   * 条件查询任务列表
   *
   * @param {Object} filters
   *   - page, size        分页
   *   - category          分类筛选
   *   - keyword           关键词搜索（标题+描述）
   *   - genderLimit       性别限制（查时可传 'NONE' 表示不过滤）
   *   - status            状态筛选，默认 'OPEN'
   *   - sortBy            排序方式：time / distance / credit
   *   - userDormitory     当前用户宿舍楼（用于距离排序）
   */
  list(filters = {}) {
    const {
      page = 1,
      size = 20,
      category,
      keyword,
      genderLimit,
      status = 'OPEN',
      sortBy = 'distance',
      userDormitory,
    } = filters;

    let sql = `
      SELECT
        t.*,
        u.student_id AS publisher_student_id,
        u.nickname   AS publisher_nickname,
        u.avatar     AS publisher_avatar,
        u.credit_score AS publisher_credit_score,
        u.gender     AS publisher_gender,
        u.dormitory  AS publisher_dormitory
      FROM task t
      JOIN user u ON t.publisher_id = u.user_id
      WHERE 1=1
    `;
    const values = [];

    // 默认只查待接单状态
    if (status) {
      sql += ' AND t.status = ?';
      values.push(status);
    }

    // 分类筛选
    if (category) {
      sql += ' AND t.category = ?';
      values.push(category);
    }

    // 关键词搜索（标题 + 描述）
    if (keyword) {
      sql += ' AND (t.title LIKE ? OR t.description LIKE ?)';
      values.push(`%${keyword}%`, `%${keyword}%`);
    }

    // 性别限制过滤：
    //   NONE      → 所有人都能看到
    //   FEMALE_ONLY → 只对女性可见（注意：列表查询时由调用方决定是否传 genderLimit）
    //   如果调用方是男性且任务设了 FEMALE_ONLY，就不显示
    //   这里用 genderLimit 参数控制：传 'ALL' 不过滤，传具体值则只显示匹配的
    if (genderLimit === 'FEMALE_ONLY') {
      sql += " AND (t.gender_limit = 'FEMALE_ONLY' OR t.gender_limit = 'NONE')";
    } else if (genderLimit === 'MALE_ONLY') {
      sql += " AND (t.gender_limit = 'MALE_ONLY' OR t.gender_limit = 'NONE')";
    }
    // 否则不过滤性别

    // 排序
    const sortMap = {
      time:     't.publish_time DESC',
      credit:   'u.credit_score DESC',
      distance: userDormitory
        ? 'CASE WHEN u.dormitory = ? THEN 0 ELSE 1 END, t.publish_time DESC'
        : 't.publish_time DESC',
    };
    const orderBy = Object.hasOwn(sortMap, sortBy) ? sortMap[sortBy] : sortMap.distance;
    if (orderBy === sortMap.distance && userDormitory) values.push(userDormitory);
    sql += ` ORDER BY ${orderBy}`;

    sql += ' LIMIT ? OFFSET ?';
    values.push(Number(size), (Number(page) - 1) * Number(size));

    return query(sql, values);
  },

  /** 条件计数 */
  async count(filters = {}) {
    const {
      category,
      keyword,
      genderLimit,
      status = 'OPEN',
    } = filters;

    let sql = 'SELECT COUNT(*) AS total FROM task t JOIN user u ON t.publisher_id = u.user_id WHERE 1=1';
    const values = [];

    if (status) {
      sql += ' AND t.status = ?';
      values.push(status);
    }
    if (category) {
      sql += ' AND t.category = ?';
      values.push(category);
    }
    if (keyword) {
      sql += ' AND (t.title LIKE ? OR t.description LIKE ?)';
      values.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (genderLimit === 'FEMALE_ONLY') {
      sql += " AND (t.gender_limit = 'FEMALE_ONLY' OR t.gender_limit = 'NONE')";
    } else if (genderLimit === 'MALE_ONLY') {
      sql += " AND (t.gender_limit = 'MALE_ONLY' OR t.gender_limit = 'NONE')";
    }

    return query(sql, values);
  },

  // ==================== 写入 ====================

  /** 创建任务 */
  async create(task, conn) {
    const insert = conn ? async (sql,args) => (await conn.execute(sql,args))[0] : query;
    const sql = `INSERT INTO task (
      publisher_id, title, description, max_acceptors, reward, category, sub_type,
      location, gender_limit, status, deadline,
      express_station, pickup_code, package_count,
      cafeteria, food_list, taste_preference,
      course_name, study_mode, expected_hours, hourly_rate,
      item_name, original_price, selling_price, item_condition, trade_location, product_status,
      team_type, member_limit, current_members, join_deadline, join_requirement
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

    return insert(sql, [
      task.publisherId,
      task.title,
      task.description || null,
      task.maxAcceptors || 1,
      task.reward || null,
      task.category,
      task.subType || null,
      task.location || null,
      task.genderLimit || 'NONE',
      'OPEN',
      task.deadline || null,
      // 跑腿
      task.expressStation || null,
      task.pickupCode || null,
      task.packageCount || null,
      task.cafeteria || null,
      task.foodList || null,
      task.tastePreference || null,
      // 学习辅导
      task.courseName || null,
      task.studyMode || null,
      task.expectedHours || null,
      task.hourlyRate || null,
      // 二手交易
      task.itemName || null,
      task.originalPrice || null,
      task.sellingPrice || null,
      task.itemCondition || null,
      task.tradeLocation || null,
      task.productStatus || null,
      // 组队匹配
      task.teamType || null,
      task.memberLimit || 2,
      1,
      task.joinDeadline || null,
      task.joinRequirement || null,
    ]);
  },

  /** 更新任务状态 */
  updateStatus(taskId, status) {
    return query('UPDATE task SET status = ? WHERE task_id = ?', [status, taskId]);
  },

  /** 删除任务（仅发布者可删） */
  delete(taskId) {
    return query('DELETE FROM task WHERE task_id = ?', [taskId]);
  },

  // ==================== 任务模板 ====================

  /** 保存模板 */
  saveTemplate(data) {
    return query(
      `INSERT INTO task_template (user_id, template_name, category, title, description, reward, location)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [data.userId, data.templateName, data.category, data.title,
        data.description || null, data.reward || null, data.location || null],
    );
  },

  /** 查询用户模板列表 */
  getTemplatesByUser(userId) {
    return query(
      'SELECT template_id,template_name,category,title,description,reward,location,create_time FROM task_template WHERE user_id = ? ORDER BY create_time DESC',
      [userId],
    );
  },

  /** 按ID查模板 */
  getTemplateById(templateId) {
    return query('SELECT * FROM task_template WHERE template_id = ?', [templateId]);
  },
};

module.exports = TaskModel;
