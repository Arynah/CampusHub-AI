const CreditService = require('../services/credit.service');

const CreditController = {

  // POST /api/reviews
  async submitReview(req, res, next) {
    try {
      const result = await CreditService.submitReview(req.body, req.user.userId);
      res.status(201).json({ code: 200, message: 'review submitted', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/users/:userId/credit
  async getUserCredit(req, res, next) {
    try {
      const credit = await CreditService.getUserCredit(Number(req.params.userId));
      res.json({ code: 200, message: 'success', data: credit });
    } catch (err) { next(err); }
  },

  // GET /api/users/:userId/reviews
  async getUserReviews(req, res, next) {
    try {
      const { page, size } = req.query;
      const result = await CreditService.getUserReviews(Number(req.params.userId), { page, size });
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // POST /api/appeals
  async submitAppeal(req, res, next) {
    try {
      const result = await CreditService.submitAppeal(req.user.userId, req.body);
      res.status(201).json({ code: 200, message: 'appeal submitted', data: result });
    } catch (err) { next(err); }
  },

  // PUT /api/admin/appeals/:appealId —— 管理员处理申诉
  async processAppeal(req, res, next) {
    try {
      const { status, handleResult } = req.body;
      const result = await CreditService.processAppeal(
        Number(req.params.appealId), req.user.userId, { status, handleResult },
      );
      res.json({ code: 200, message: 'appeal processed', data: result });
    } catch (err) { next(err); }
  },
};

module.exports = CreditController;
