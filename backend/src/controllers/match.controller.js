const MatchService = require('../services/match.service');

const MatchController = {

  // GET /api/match/recommend?strategy=distance
  async recommend(req, res, next) {
    try {
      const { strategy } = req.query;
      const result = await MatchService.recommend(req.user.userId, strategy);
      res.json({ code: 200, message: 'success', data: result });
    } catch (err) { next(err); }
  },

  // GET /api/match/strategies
  async getStrategies(req, res, next) {
    try {
      const strategies = MatchService.getAvailableStrategies();
      res.json({ code: 200, message: 'success', data: { strategies } });
    } catch (err) { next(err); }
  },
};

module.exports = MatchController;
