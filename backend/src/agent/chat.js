const { createHash } = require('node:crypto');
const db = require('../config/db');
const { fail, sensitive } = require('./policy');
const { append } = require('./events');
const { z } = require('zod');
const schema = z.strictObject({
  text: z
    .string()
    .transform((s) => s.normalize('NFKC').trim())
    .pipe(
      z
        .string()
        .min(1)
        .max(500)
        .refine((s) => !sensitive.test(s) && !/[\u0000-\u0008\u000b-\u001f]/.test(s)),
    ),
});

async function messages(actor, taskId, write, key, body) {
  if (!Number.isSafeInteger(taskId) || taskId < 1) fail('任务编号无效');
  const parsed = schema.safeParse(body);
  if (write && (!parsed.success || !key || !/^[a-zA-Z0-9._:-]{1,128}$/.test(key)))
    fail('请检查消息内容和幂等键，私密信息请使用交接页');
  return db.transaction(async (conn) => {
    const q = async (sql, args) => (await conn.execute(sql, args))[0];
    const [flow] = await q('SELECT order_id FROM ai_flow WHERE task_id=? FOR UPDATE', [taskId]);
    if (!flow) fail('任务不存在', 404, 'NOT_FOUND');
    const [order] = await q(
      'SELECT publisher_id,receiver_id,status FROM order_table WHERE order_id=? AND task_id=? FOR UPDATE',
      [flow.order_id, taskId],
    );
    if (!order || ![order.publisher_id, order.receiver_id].includes(actor))
      fail('无权查看会话', 403, 'FORBIDDEN');
    if (!['ACCEPTED', 'IN_PROGRESS', 'PENDING_CONFIRM'].includes(order.status))
      fail('会话已关闭', 409, 'ORDER_INACTIVE');
    if (!write) {
      const rows = await q(
        'SELECT id,sender_id AS senderId,body AS text,created_at FROM ai_chat WHERE task_id=? AND order_id=? ORDER BY id',
        [taskId, flow.order_id],
      );
      return {
        items: rows.map(({ created_at, ...item }) => ({
          ...item,
          createdAt: new Date(created_at).toISOString(),
        })),
      };
    }
    const { text } = parsed.data;
    const digest = createHash('sha256')
      .update(JSON.stringify([taskId, flow.order_id, text]))
      .digest('hex');
    const args = [actor, 'CHAT', key];
    await q(
      'INSERT INTO ai_action(actor,verb,request_key,digest) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE digest=digest',
      [...args, digest],
    );
    const where = ' WHERE actor=? AND verb=? AND request_key=?';
    const [prior] = await q('SELECT digest,result FROM ai_action' + where + ' FOR UPDATE', args);
    if (prior.digest !== digest) fail('请求键冲突', 409, 'KEY_CONFLICT');
    if (prior.result) return prior.result;
    const now = Date.now();
    const { insertId: id } = await q(
      'INSERT INTO ai_chat(task_id,order_id,sender_id,body,created_at) VALUES(?,?,?,?,?)',
      [taskId, flow.order_id, actor, text, now],
    );
    const result = { id, senderId: actor, text, createdAt: new Date(now).toISOString() };
    await q('UPDATE ai_action SET result=?' + where, [JSON.stringify(result), ...args]);
    await append(q, [order.publisher_id, order.receiver_id], 'message.created', {
      taskId,
      messageId: id,
    });
    return result;
  });
}

async function handle(req, res, next) {
  try {
    const data = await messages(
      req.user.userId,
      Number(req.params.id),
      req.method === 'POST',
      req.get('Idempotency-Key'),
      req.body,
    );
    res.json({ code: 200, message: 'ok', traceId: res.locals.traceId, data });
  } catch (err) {
    next(err);
  }
}
module.exports = { handle, schema };
