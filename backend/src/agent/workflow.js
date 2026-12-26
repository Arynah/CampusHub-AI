const { z } = require('zod');
const crypto = require('node:crypto');
const db = require('../config/db');
const { fail } = require('./policy');
const id = z.int().positive();
const params = {
  INVITE: { helperId: id },
  APPLY: {},
  RESPOND: { invitationId: id, accepted: z.boolean() },
  SELECT: { helperId: id },
  BACK: {},
  CONFIRM_ORDER: { helperId: id },
  CANCEL: {},
  FINISH: {},
  CONFIRM_DONE: {},
};
const schema = z.discriminatedUnion(
  'action',
  Object.entries(params).map(([name, extra]) =>
    z.strictObject({ action: z.literal(name), version: id, cardId: z.string().max(128), ...extra }),
  ),
);
const deny = () => fail('无权执行该操作', 403, 'FORBIDDEN');
const conflict = () => fail('请刷新任务并重新确认', 409, 'STALE_VERSION');

async function load(q, n) {
  const [t] = await q(
    `SELECT f.*,t.publisher_id,t.title,t.status,t.max_acceptors,d.snapshot
    FROM ai_flow f JOIN task t USING(task_id) JOIN ai_draft d ON d.id=f.draft_id
    WHERE f.task_id=? FOR UPDATE`,
    [n],
  );
  if (!t) fail('未找到协作任务', 404, 'NOT_FOUND');
  t.people = await q(
    `SELECT r.helper_id AS helperId,COALESCE(u.nickname,'同学') AS nickname
    FROM ai_response r JOIN user u ON r.helper_id=u.user_id WHERE task_id=? FOR UPDATE`,
    [n],
  );
  t.invites = await q(
    "SELECT id,helper_id FROM ai_invitation WHERE task_id=? AND state='PENDING' FOR UPDATE",
    [n],
  );
  return t;
}

function view(t, actor) {
  const { task_id: taskId, phase, version, title } = t;
  const owner = actor === t.publisher_id;
  const helper = actor === t.selected_helper_id;
  const invite = t.invites.find((i) => i.helper_id === actor);
  const responded = t.people.some((p) => p.helperId === actor);
  if (!owner && (t.order_id ? !helper : phase !== 'OPEN' && !responded && !invite)) deny();
  const invitationId = phase === 'OPEN' && invite ? invite.id : null;
  const actions = owner
    ? {
        OPEN: ['INVITE', 'CANCEL'],
        PENDING_CONFIRM: ['CONFIRM_DONE'],
        CHOOSING: ['SELECT', 'CANCEL'],
        PREVIEW: ['BACK', 'CONFIRM_ORDER'],
      }[phase] || []
    : helper && phase === 'ACCEPTED'
      ? ['FINISH']
      : phase === 'OPEN'
        ? [invitationId ? 'RESPOND' : 'APPLY']
        : [];
  const kind = { CHOOSING: 'CANDIDATES', PREVIEW: 'ORDER_PREVIEW' }[phase] || 'PROGRESS';
  return {
    taskId,
    phase,
    title,
    version,
    fields: t.snapshot.fields,
    orderId: phase === 'CANCELLED' ? null : t.order_id,
    role: owner ? 'PUBLISHER' : helper || responded || invite ? 'HELPER' : 'VIEWER',
    invitationId,
    selectedHelperId: owner || helper ? t.selected_helper_id : null,
    candidates: owner ? t.people : [],
    card: {
      schemaVersion: 1,
      cardId: 't' + taskId + '-v' + version,
      kind,
      title,
      editable: [],
      actions,
    },
  };
}

async function eligible(q, user) {
  const [u] = await q(
    "SELECT user_id FROM user WHERE user_id=? AND status='ACTIVE' AND verification_status='VERIFIED' AND credit_score>=400 FOR SHARE",
    [user],
  );
  if (!u) deny();
}
async function change(q, t, actor, b) {
  const n = t.task_id,
    h = b.helperId;
  const card = view(t, actor).card;
  if (b.version !== t.version || b.cardId !== card.cardId) conflict();
  if (!card.actions.includes(b.action)) deny();
  if (['FINISH', 'CONFIRM_DONE'].includes(b.action)) {
    if (!t.order_id || t.status !== 'IN_PROGRESS') conflict();
    const result = await require('../services/order.service').completeOrder(t.order_id, actor, {
      q,
      t,
    });
    await q('UPDATE ai_flow SET phase=?,version=version+1 WHERE task_id=?', [result.status, n]);
    await require('./events').append(q, [t.publisher_id, t.selected_helper_id], 'task.changed', {
      taskId: n,
      version: t.version + 1,
    });
    return view(await load(q, n), actor);
  }
  if (t.status !== 'OPEN' || t.order_id) conflict();
  if (expired(t.snapshot.fields.deadline, b.action)) conflict();
  let phase = t.phase,
    selected = null,
    order = null;
  switch (b.action) {
    case 'INVITE':
      if (h === actor) deny();
      await eligible(q, h);
      if (t.invites.some((i) => i.helper_id === h)) conflict();
      await q(
        "INSERT INTO ai_invitation(task_id,helper_id) VALUES(?,?) ON DUPLICATE KEY UPDATE state='PENDING'",
        [n, h],
      );
      break;
    case 'RESPOND':
    case 'APPLY':
      if (b.action === 'RESPOND') {
        if (!t.invites.some((i) => i.id === b.invitationId && i.helper_id === actor)) deny();
        await q('UPDATE ai_invitation SET state=? WHERE id=?', [
          b.accepted ? 'YES' : 'NO',
          b.invitationId,
        ]);
        if (!b.accepted) break;
      }
      await eligible(q, actor);
      await q('INSERT INTO ai_response(task_id,helper_id) VALUES(?,?)', [n, actor]);
      phase = 'CHOOSING';
      break;
    case 'SELECT':
    case 'CONFIRM_ORDER':
      if (!t.people.some((p) => p.helperId === h)) deny();
      selected = h;
      phase = 'PREVIEW';
      if (b.action === 'SELECT') break;
      if (h !== t.selected_helper_id || t.max_acceptors !== 1) conflict();
      await eligible(q, actor);
      await eligible(q, h);
      if (
        (
          await q(
            "SELECT order_id FROM order_table WHERE task_id=? AND status!='CANCELLED' FOR UPDATE",
            [n],
          )
        ).length
      )
        conflict();
      order = (
        await q(
          "INSERT INTO order_table(task_id,publisher_id,receiver_id,status,accept_time) VALUES(?,?,?,'ACCEPTED',NOW())",
          [n, actor, h],
        )
      ).insertId;
      await q("UPDATE task SET status='IN_PROGRESS' WHERE task_id=?", [n]);
      await q(
        "INSERT INTO message(sender_id,receiver_id,title,content,type,related_id) VALUES(?,?,'订单已确认','请查看协作任务','ORDER_UPDATE',?)",
        [actor, h, order],
      );
      phase = 'ACCEPTED';
      break;
    case 'BACK':
      phase = 'CHOOSING';
      break;
    case 'CANCEL':
      phase = 'CANCELLED';
      await q("UPDATE task SET status='CANCELLED' WHERE task_id=?", [n]);
      break;
  }
  await q(
    'UPDATE ai_flow SET version=version+1,phase=?,selected_helper_id=?,order_id=? WHERE task_id=?',
    [phase, selected, order, n],
  );
  const next = await load(q, n);
  const audience = new Set([
    actor,
    t.publisher_id,
    ...next.people.map((p) => p.helperId),
    ...next.invites.map((i) => i.helper_id),
  ]);
  await require('./events').append(q, order ? [actor, selected] : [...audience], 'task.changed', {
    taskId: n,
    version: next.version,
  });
  return view(next, actor);
}

async function run(actor, n, op, body, key) {
  if (!id.safeParse(n).success) fail('任务编号无效');
  const write = op === 'actions' || op === 'share';
  const parsed =
    op === 'actions'
      ? schema.safeParse(body)
      : z.strictObject({ pickupCode: z.string().trim().min(1).max(50) }).safeParse(body);
  if (write && (!parsed.success || !key || !/^[a-zA-Z0-9._:-]{1,128}$/.test(key))) fail('请求无效');
  return db.transaction(async (conn) => {
    const q = async (sql, args) => (await conn.execute(sql, args))[0];
    const t = await load(q, n);
    if (op === 'detail') return view(t, actor);
    if (op !== 'actions') {
      // Identity comes from the locked order, never from the caller's role or task card.
      const [o] = await q(
        "SELECT publisher_id,receiver_id FROM order_table WHERE order_id=? AND task_id=? AND status='ACCEPTED' FOR UPDATE",
        [t.order_id, n],
      );
      if (!o || actor !== (write ? o.publisher_id : o.receiver_id)) deny();
      if (op === 'read') return require('./handoff').read(q, t.order_id);
      if (!write) deny();
    } else view(t, actor);
    const b = parsed.data;
    // Reserve and replay under the task lock before testing stale card versions.
    const args = [actor, b.action || 'HANDOFF', key];
    const digest = crypto
      .createHmac('sha256', process.env.JWT_SECRET)
      .update(JSON.stringify([n, b]))
      .digest('hex');
    await q(
      'INSERT INTO ai_action(actor,verb,request_key,digest) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE digest=digest',
      [...args, digest],
    );
    const where = ' WHERE actor=? AND verb=? AND request_key=?';
    const [prior] = await q('SELECT digest,result FROM ai_action' + where + ' FOR UPDATE', args);
    if (prior.digest !== digest) fail('请求键冲突', 409, 'KEY_CONFLICT');
    if (prior.result) return prior.result;
    const result =
      op === 'actions'
        ? await change(q, t, actor, b)
        : await require('./handoff').share(q, t.order_id, b.pickupCode);
    await q('UPDATE ai_action SET result=?' + where, [JSON.stringify(result), ...args]);
    return result;
  });
}
function expired(deadline, action) {
  return !['BACK', 'CANCEL'].includes(action) && !(Date.parse(deadline) > Date.now());
}

module.exports = { run, view, schema, expired };
