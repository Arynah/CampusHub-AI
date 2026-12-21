const TaskService = require('../services/task.service');
const UserModel = require('../models/user.model');

/**
 * 任务控制器
 */
const TaskController = {

  // ==================== 发布任务 ====================

  // POST /api/tasks
  async createTask(req, res, next) {
    try {
      const result = await TaskService.createTask(req.body, req.user.userId);

      res.status(201).json({
        code: 200,
        message: 'task created',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // ==================== 任务列表 ====================

  // GET /api/tasks
  // 查询参数：page, size, category, keyword, sortBy, genderLimit, status
  async listTasks(req, res, next) {
    try {
      const { page, size, category, keyword, sortBy, status } = req.query;

      // 获取当前用户信息（用于性别过滤和距离排序）
      let currentUser = null;
      if (req.user) {
        const rows = await UserModel.findById(req.user.userId);
        if (rows.length > 0) {
          currentUser = rows[0];
        }
      }

      const result = await TaskService.queryTaskList(
        { page, size, category, keyword, sortBy, status },
        currentUser,
      );

      res.json({
        code: 200,
        message: 'success',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // ==================== 任务详情 ====================

  // GET /api/tasks/:taskId
  async getTaskDetail(req, res, next) {
    try {
      const task = await TaskService.queryTaskDetail(Number(req.params.taskId));

      res.json({
        code: 200,
        message: 'success',
        data: task,
      });
    } catch (err) {
      next(err);
    }
  },

  // ==================== 取消任务 ====================

  // POST /api/tasks/:taskId/cancel
  async cancelTask(req, res, next) {
    try {
      const result = await TaskService.cancelTask(Number(req.params.taskId), req.user.userId);

      const message = result.creditChange !== 0
        ? `任务已取消，${result.creditReason}`
        : '任务已取消';

      res.json({
        code: 200,
        message,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // ==================== 删除任务 ====================

  // DELETE /api/tasks/:taskId
  async deleteTask(req, res, next) {
    try {
      await TaskService.deleteTask(Number(req.params.taskId), req.user.userId);

      res.json({
        code: 200,
        message: 'task deleted',
        data: null,
      });
    } catch (err) {
      next(err);
    }
  },

  // ==================== 模板管理 ====================

  // POST /api/tasks/templates
  async saveTemplate(req, res, next) {
    try {
      const result = await TaskService.saveTemplate(req.body, req.user.userId);

      res.status(201).json({
        code: 200,
        message: 'template saved',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/tasks/templates
  async getMyTemplates(req, res, next) {
    try {
      const templates = await TaskService.getMyTemplates(req.user.userId);

      res.json({
        code: 200,
        message: 'success',
        data: { records: templates },
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/tasks/templates/:templateId/publish
  async publishFromTemplate(req, res, next) {
    try {
      const result = await TaskService.createFromTemplate(
        Number(req.params.templateId),
        req.user.userId,
      );

      res.status(201).json({
        code: 200,
        message: 'task created from template',
        data: result,
      });
    } catch (err) {
      next(err);
    }
  },
};

module.exports = TaskController;
