process.env.NODE_ENV = 'test';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const nodePath = require('node:path');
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
    fs.readFileSync(nodePath.resolve(__dirname, '../.env.smoke')),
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

  async function stream(token, cursor) {
    const controller = new AbortController();
    const res = await fetch(base + '/v1/events', {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      headers: { Authorization: 'Bearer ' + token, ...(cursor ? { 'Last-Event-ID': cursor } : {}) },
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text.event-stream/);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    async function next() {
      while (true) {
        while (!buffer.includes('\n\n')) {
          const { done, value } = await reader.read();
          assert.ok(!done);
          buffer += value;
        }
        const index = buffer.indexOf('\n\n');
        const raw = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (raw.startsWith(':')) continue;
        const [id, event, data] = raw.split('\n');
        return { id: id.slice(4), event: event.slice(7), data: JSON.parse(data.slice(6)) };
      }
    }
    return { next, close: () => controller.abort() };
  }
  async function order() {
    const t = await publish();
    await act(t, h, 'APPLY');
    const preview = await act(await get(t, p), p, 'SELECT', { helperId });
    return act(preview, p, 'CONFIRM_ORDER', { helperId });
  }
  await http('/v1/events', null, null, null, 401);
  // Simulate an unavailable provider without sending any request to the cloud.
  const priorKey = process.env.DEEPSEEK_API_KEY;
  process.env.MODEL_MODE = 'cloud';
  delete process.env.DEEPSEEK_API_KEY;
  try {
    const fallback = (await http(turn, p, { version: 0, text: '从北门取两件快递' }, randomUUID()))
      .data;
    assert.equal(fallback.fallbackReason, 'NO_KEY');
    const manual = (
      await http(
        turn,
        p,
        { draftId: fallback.draftId, version: fallback.version, patch: { packageCount: 3 } },
        randomUUID(),
      )
    ).data;
    assert.equal(manual.fields.packageCount, 3);
    assert.equal(manual.fields.expressStation, '北门');
    assert.deepEqual(await counts(), before);
  } finally {
    process.env.MODEL_MODE = 'rule';
    if (priorKey !== undefined) process.env.DEEPSEEK_API_KEY = priorKey;
  }
  const a = await order();
  const b = await order();
  const path = url(a) + '/messages';
  const start = await stream(p);
  const reset = await start.next();
  assert.equal(reset.event, 'sync.reset');
  start.close();
  await http(path, x, null, null, 403);
  await http(path, x, { text: '测试' }, randomUUID(), 403);
  await http(path, h, { text: '   ' }, randomUUID(), 400);
  await http(path, h, { text: '取件码禁止发送' }, randomUUID(), 400);
  const key = randomUUID();
  const send = () => http(path, h, { text: '图书馆门口见' }, key);
  const [one, two] = await Promise.all([send(), send()]);
  assert.deepEqual(one.data, two.data);
  await http(path, h, { text: '更改' }, key, 409);
  const online = await stream(p, reset.id);
  const evt = await online.next();
  assert.equal(evt.event, 'message.created');
  assert.deepEqual(evt.data, { taskId: a.taskId, messageId: one.data.id });
  assert.equal(BigInt(evt.id), BigInt(reset.id) + 1n);
  const duplicate = await stream(p, reset.id);
  assert.deepEqual(await duplicate.next(), evt);
  duplicate.close();
  assert.deepEqual((await http(path, p)).data.items, [one.data]);
  assert.deepEqual((await http(url(b) + '/messages', p)).data.items, []);
  const other = await stream(x, evt.id);
  const own = await other.next();
  assert.equal(own.event, 'sync.reset');
  assert.deepEqual(own.data, {});
  assert.notEqual(own.id, evt.id);
  other.close();
  const ack = await http(path, p, { text: '好的' }, randomUUID());
  assert.equal((await online.next()).data.messageId, ack.data.id);
  assert.equal((await get(a, h)).version, a.version);
  const off = await stream(h);
  const last = await off.next();
  off.close();
  await http('/orders/' + a.orderId + '/cancel', h, { reason: '测试取消' }, randomUUID());
  const recovered = await stream(h, last.id);
  assert.equal((await recovered.next()).event, 'task.changed');
  recovered.close();
  assert.equal((await get(a, h)).phase, 'CANCELLED');
  await http(path, h, { text: '关闭' }, randomUUID(), 409);
  await http(path, p, null, null, 409);
  online.close();
  await http('/orders/' + b.orderId + '/cancel', h, { reason: '测试取消' }, randomUUID());
  console.log(
    'passed',
    calls,
    'HTTP requests plus SSE reset, replay, duplicate, live, account isolation and recovery',
  );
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
    err.stack?.split('\n').find((s) => s.includes('d5-smoke.js:')),
  );
  process.exitCode = 1;
});
