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

// Both legacy and managed OPEN tasks are visible.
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

function workflow(op) {
  return async (req, res, next) => {
    try {
      const data = await require('../agent/workflow').run(
        req.user.userId,
        Number(req.params.id),
        op,
        req.body,
        req.get('Idempotency-Key'),
      );
      const payload = { code: 200, message: 'ok', traceId: res.locals.traceId, data };
      // Only this authorized one-field response may bypass the public JSON filter.
      if (op === 'read') return res.type('json').send(JSON.stringify(payload));
      res.json(payload);
    } catch (err) {
      next(err);
    }
  };
}
router.get('/tasks/:id', workflow('detail'));
router.post('/tasks/:id/actions', workflow('actions'));
router.post('/tasks/:id/handoff', workflow('share'));
router.get('/tasks/:id/handoff', workflow('read'));
router.get('/events', require('../agent/events').stream);
router.get('/tasks/:id/messages', require('../agent/chat').handle);
router.post('/tasks/:id/messages', require('../agent/chat').handle);

module.exports = router;
