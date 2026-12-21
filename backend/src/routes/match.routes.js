const { Router } = require('express');
const MatchController = require('../controllers/match.controller');
const { authMiddleware } = require('../middleware/auth');

const router = Router();

// GET /api/match/recommend?strategy=distance|time|credit|history
router.get('/recommend', authMiddleware, MatchController.recommend);

// GET /api/match/strategies
router.get('/strategies', MatchController.getStrategies);

module.exports = router;
