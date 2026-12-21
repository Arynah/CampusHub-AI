const AdminService = require('../services/admin.service');

const AdminController = {

  // POST /api/admin/login
  async login(req, res, next) {
    try {
      const { username, password } = req.body;
      const result = await AdminService.login(username, password);
      res.json({ code: 200, message: 'admin login success', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/admin/users
  async listUsers(req, res, next) {
    try {
      const { page, size, keyword, status, verificationStatus } = req.query;
      const result = await AdminService.listUsers({ page, size, keyword, status, verificationStatus });
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // PUT /api/admin/users/:userId/status
  async setUserStatus(req, res, next) {
    try {
      const { status, reason } = req.body;
      const result = await AdminService.setUserStatus(Number(req.params.userId), status, reason);
      res.json({ code: 200, message: 'user status updated', data: result });
    } catch (err) { next(err); }
  },

  // PUT /api/admin/users/:userId/credit
  async adjustCredit(req, res, next) {
    try {
      const { changeValue, reason } = req.body;
      const result = await AdminService.adjustCredit(Number(req.params.userId), changeValue, reason);
      res.json({ code: 200, message: 'credit adjusted', data: result });
    } catch (err) { next(err); }
  },

  // DELETE /api/admin/tasks/:taskId
  async deleteTask(req, res, next) {
    try {
      const { reason } = req.body;
      const result = await AdminService.deleteTask(Number(req.params.taskId), reason);
      res.json({ code: 200, message: 'task deleted', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/admin/reports
  async listReports(req, res, next) {
    try {
      const { page, size, status, reportType } = req.query;
      const result = await AdminService.listReports({ page, size, status, reportType });
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // POST /api/reports
  async submitReport(req, res, next) {
    try {
      const result = await require('../services/admin.service');
      // Reports are submitted via the report model
      const ReportModel = require('../models/report.model');
      const r = await ReportModel.create({
        reporterId: req.user.userId,
        targetType: req.body.targetType,    // TASK / USER / MESSAGE
        targetId: req.body.targetId,
        reportType: req.body.reportType,     // FRAUD/PORNOGRAPHY/ILLEGAL_TRADE/PERSONAL_ATTACK/OTHER
        reason: req.body.reason,
      });
      res.status(201).json({ code: 200, message: 'report submitted', data: { reportId: r.insertId } });
    } catch (err) { next(err); }
  },

  // PUT /api/admin/reports/:reportId
  async processReport(req, res, next) {
    try {
      const { verdict, handleResult } = req.body;
      const result = await AdminService.processReport(
        Number(req.params.reportId), req.user.userId, { verdict, handleResult },
      );
      res.json({ code: 200, message: 'report processed', data: result });
    } catch (err) { next(err); }
  },

  // POST /api/admin/orders/:orderId/arbitrate
  async arbitrateDispute(req, res, next) {
    try {
      const { responsibleParty, compensation, reason } = req.body;
      const result = await AdminService.arbitrateDispute(
        Number(req.params.orderId), { responsibleParty, compensation, reason },
      );
      res.json({ code: 200, message: 'dispute arbitrated', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/admin/dashboard
  async getDashboard(req, res, next) {
    try {
      const stats = await AdminService.getDashboardStats();
      res.json({ code: 200, message: 'success', data: stats });
    } catch (err) { next(err); }
  },
};

module.exports = AdminController;
