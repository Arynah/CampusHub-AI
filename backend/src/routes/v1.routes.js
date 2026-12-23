const { randomUUID } = require('node:crypto');
const { Router } = require('express');
const { authMiddleware } = require('../middleware/auth');
const TaskModel = require('../models/task.model');

const router = Router();
router.use((req, res, next) => {
  res.locals.traceId = randomUUID();
  res.set('Cache-Control', 'no-store');
  next();
}, authMiddleware);

router.use('/drafts', require('./drafts.routes'));

// D1: only OPEN tasks have a read-only mapping before workflow storage lands.
router.get('/tasks', async (req, res, next) => {
  const { scope = 'public' } = req.query;
  const { traceId } = res.locals;
  if (!['public', 'mine'].includes(scope)) {
    return res.status(400).json({ code: 400, message: '无效的任务范围', traceId, data: null });
  }
  try {
    const items = await TaskModel.listOpenSummaries(scope === 'mine' ? req.user.userId : null);
    res.json({ code: 200, message: 'ok', traceId, data: { items } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
