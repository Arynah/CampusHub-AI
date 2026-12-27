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
  assert.equal(route === '/reviews' && res.status === 201 ? 200 : res.status, result.code);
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
  await act(t, h, 'APPLY');
  const preview = await act(await get(t, p), p, 'SELECT', { helperId });
  const active = await act(preview, p, 'CONFIRM_ORDER', { helperId });
  const orderId = active.orderId;
  const legacy = '/orders/' + orderId;
  const review = {
    orderId,
    star: 4,
    punctualScore: 4,
    communicationScore: 4,
    completionScore: 4,
    content: '准时',
  };
  const handoff = url(t) + '/handoff';
  await http(handoff, p, { pickupCode: randomUUID() }, randomUUID());
  await http(legacy, x, null, null, 403);
  await http(legacy, h);
  await http(legacy + '/cancel', x, {}, null, 403);
  await http(legacy + '/complete', h, {}, null, 409);
  await http('/reviews', p, review, null, 400);
  await act(active, p, 'CONFIRM_DONE', {}, 403);
  await act(active, x, 'FINISH', {}, 403);
  const pending = await act(active, h, 'FINISH');
  assert.equal(pending.phase, 'PENDING_CONFIRM');
  await act(pending, h, 'CONFIRM_DONE', {}, 403);
  await http('/reviews', h, review, null, 400);
  const key = randomUUID();
  const confirm = () => act(pending, p, 'CONFIRM_DONE', {}, 200, key);
  const pair = await Promise.all([confirm(), confirm()]);
  assert.deepEqual(pair[0], pair[1]);
  assert.equal(pair[0].phase, 'COMPLETED');
  await act(pending, p, 'CONFIRM_DONE', {}, 409);
  await http(handoff, h, null, null, 403);
  assert.equal(
    (await db.query('SELECT order_id FROM ai_handoff WHERE order_id=?', [orderId])).length,
    0,
  );
  await http('/reviews', x, review, null, 403);
  await http('/reviews', p, { ...review, star: 4.5 }, null, 400);
  for (const token of [p, h]) {
    const send = () => http('/reviews', token, review, null, 0);
    const results = await Promise.all([send(), send()]);
    assert.deepEqual(results.map((r) => r.code).sort(), [200, 409]);
  }
  assert.equal(
    (await db.query('SELECT review_id FROM review WHERE order_id=?', [orderId])).length,
    2,
  );
  assert.equal(
    (
      await db.query(
        "SELECT record_id FROM credit_record WHERE related_id=? AND reason LIKE '订单#%评价'",
        [orderId],
      )
    ).length,
    2,
  );
  const [notice] = await db.query(
    "SELECT message_id FROM message WHERE related_id=? AND receiver_id=? AND type='REVIEW_NOTICE'",
    [orderId, helperId],
  );
  for (const [token, status] of [
    [x, 403],
    [h, 200],
  ]) {
    const res = await fetch(base + '/messages/' + notice.message_id + '/read', {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + token },
    });
    assert.equal(res.status, status);
    calls++;
  }
  assert.equal((await get(t, h)).version, pair[0].version);
  console.log('passed', calls, 'requests, order', orderId, 'reviews 2 credit records 2');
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
    err.stack?.split('\n').find((s) => s.includes('d6-smoke.js:')),
  );
  process.exitCode = 1;
});
