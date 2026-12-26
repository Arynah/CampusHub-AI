const router = require('express').Router();
const { turn, load } = require('../agent/draft');

function respond(action) {
  return async (req, res, next) => {
    try {
      const data = await action(req, req.user.userId);
      res.json({ code: 200, message: 'ok', traceId: res.locals.traceId, data });
    } catch (err) {
      next(err);
    }
  };
}

router.post(
  '/turn',
  respond(async (req, owner) => {
    const metrics = require('../agent/metrics');
    return metrics.measure(req.res.locals.traceId, () => turn(owner, req.get('Idempotency-Key'), req.body));
  }),
);
router.get(
  '/:id',
  respond(async (req, owner) => (await load(owner, Number(req.params.id))).snapshot),
);

router.post('/:id/actions', respond((req, owner) =>
  require('../agent/publish').act(owner, Number(req.params.id), req.get('Idempotency-Key'), req.body)));
module.exports = router;
