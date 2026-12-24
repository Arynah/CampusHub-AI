process.env.NODE_ENV = 'test';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/config/db');
const { start } = require('../src/index');
const cloud = false;
process.env.MODEL_MODE = cloud ? 'cloud' : 'rule';
const base = 'http://127.0.0.1:3100/api';
let calls = 0;
async function http(route, token, body, key, expected = 200) {
  const res = await fetch(base + route, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(key && { 'Idempotency-Key': key }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await res.json();
  if (route.endsWith('/handoff')) assert.equal(res.headers.get('cache-control'), 'no-store');
  if (expected && res.status !== expected) console.log(route, res.status, result.reason);
  if (expected) assert.equal(res.status, expected, route + ' ' + res.status + ' ' + result.reason);
  assert.equal(res.status, result.code);
  if (route.startsWith('/v1/')) assert.ok(result.traceId);
  calls++;
  return result;
}

async function verify() {
  const counts = async () =>
    (
      await db.query(
        'SELECT DATABASE() AS db,(SELECT COUNT(*) FROM task) AS tasks,(SELECT COUNT(*) FROM order_table) AS orders',
      )
    )[0];
  const before = await counts();
  assert.equal(before.db, 'campushub_ai_v3_test');
  const passwords = require('dotenv').parse(
    fs.readFileSync(path.resolve(__dirname, '../.env.smoke')),
  );
  const login = async (studentId, password) =>
    (await http('/auth/login', null, { studentId, password })).data.token;
  const p = await login('990000001', passwords.P);
  const x = await login('990000003', passwords.X);
  const turn = '/v1/drafts/turn';

  const create = async (patch) => (await http(turn, p, { version: 0, patch }, randomUUID())).data;

  const h = await login('990000002', passwords.H);
  const [helper] = await db.query('SELECT user_id FROM user WHERE student_id=?', ['990000002']);
  const helperId = helper.user_id;
  const publish = async () => {
    const d = await create({
      subType: 'EXPRESS',
      packageCount: 2,
      expressStation: '北门',
      location: '图书馆',
      rewardFen: 101,
      deadline: new Date(Date.now() + 86400000).toISOString(),
    });
    return (
      await http(
        '/v1/drafts/' + d.draftId + '/actions',
        p,
        { action: 'PUBLISH', version: d.version, cardId: d.card.cardId },
        randomUUID(),
      )
    ).data;
  };
  const url = (t) => '/v1/tasks/' + t.taskId;
  const get = async (t, user) => (await http(url(t), user)).data;
  const act = async (t, user, action, extra = {}, status = 200, key = randomUUID()) =>
    (
      await http(
        url(t) + '/actions',
        user,
        { action, version: t.version, cardId: t.card.cardId, ...extra },
        key,
        status,
      )
    ).data;
  const t = await publish();
  await act(t, p, 'APPLY', {}, 403);
  const [owner] = await db.query('SELECT user_id FROM user WHERE student_id=?', ['990000001']);
  await act(t, p, 'INVITE', { helperId: owner.user_id }, 403);
  await act(t, p, 'INVITE', { helperId });
  const invited = await get(t, h);
  const answer = { invitationId: invited.invitationId, accepted: true };
  await act(invited, x, 'RESPOND', answer, 403);
  await act(invited, h, 'RESPOND', answer);
  await act(invited, h, 'RESPOND', answer, 409);
  const choosing = await get(t, p);
  await act(choosing, p, 'SELECT', { helperId: 999999 }, 403);
  const preview = await act(choosing, p, 'SELECT', { helperId });
  const back = await act(preview, p, 'BACK');
  assert.equal(back.candidates[0].helperId, helperId);
  await act(preview, p, 'CONFIRM_ORDER', { helperId }, 409);
  const ready = await act(back, p, 'SELECT', { helperId });
  await act(ready, x, 'CONFIRM_ORDER', { helperId }, 403);
  await act(ready, h, 'CONFIRM_ORDER', { helperId }, 403);
  await http('/tasks/' + t.taskId + '/accept', h, {}, null, 409);
  assert.equal((await counts()).orders, before.orders);
  const key = randomUUID();
  const confirm = () => act(ready, p, 'CONFIRM_ORDER', { helperId }, 200, key);
  let one, two;
  if (process.argv.includes('--distinct')) {
    const submit = () =>
      http(
        url(ready) + '/actions',
        p,
        { action: 'CONFIRM_ORDER', version: ready.version, cardId: ready.card.cardId, helperId },
        randomUUID(),
        0,
      );
    const pair = await Promise.all([submit(), submit()]);
    assert.deepEqual(pair.map((r) => r.code).sort(), [200, 409]);
    one = pair.find((r) => r.code === 200).data;
    two = await get(t, p);
  } else [one, two] = await Promise.all([confirm(), confirm()]);
  assert.ok(one.orderId && one.orderId === two.orderId);
  assert.equal((await get(t, h)).orderId, one.orderId);
  await act(ready, p, 'CONFIRM_ORDER', { helperId }, 409);
  const handoff = url(t) + '/handoff';
  const pickupCode = randomUUID();
  await http(handoff, h, { pickupCode }, randomUUID(), 403);
  await http(handoff, p, { pickupCode }, randomUUID());
  await http(handoff, p, null, null, 403);
  await http(handoff, x, null, null, 403);
  await http(url(t) + '/messages', x, null, null, 403);
  assert.ok((await http(handoff, h)).data.pickupCode === pickupCode);
  for (const route of [url(t), '/tasks', '/v1/tasks?scope=mine', '/v1/tasks']) {
    const text = JSON.stringify(await http(route, h));
    assert.ok(!text.includes(pickupCode) && !/pickup_?code/i.test(text));
  }
  const [race] = await Promise.all([
    http(handoff, h, null, null, 0),
    http('/orders/' + one.orderId + '/cancel', h, { reason: '测试取消' }, randomUUID()),
  ]);
  assert.ok([200, 403].includes(race.code));
  await http(handoff, h, null, null, 403);
  assert.equal(
    (await db.query('SELECT order_id FROM ai_handoff WHERE order_id=?', [one.orderId])).length,
    0,
  );
  assert.equal((await get(t, p)).phase, 'CANCELLED');
  const second = await publish();
  await act(second, p, 'INVITE', { helperId });
  const pending = await get(second, h);
  assert.ok(
    (await http('/v1/tasks?scope=mine', h)).data.items.some((i) => i.taskId === second.taskId),
  );
  const refused = await act(pending, h, 'RESPOND', {
    invitationId: pending.invitationId,
    accepted: false,
  });
  assert.equal(refused.phase, 'OPEN');
  await act(refused, h, 'APPLY');
  const cancel = await act(await get(second, p), p, 'CANCEL');
  assert.equal(cancel.phase, 'CANCELLED');
  assert.equal((await counts()).orders - before.orders, 1);
  console.log(calls, 'requests; task', t.taskId, 'order', one.orderId, 'delta +1');
}
async function main() {
  let server;
  try {
    server = await start();
    await verify();
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    await db.close();
  }
}
main().catch((err) => {
  console.error(
    err.code || err.name,
    err.stack?.split('\n').find((s) => s.includes('d4-smoke.js:')),
  );
  process.exitCode = 1;
});
