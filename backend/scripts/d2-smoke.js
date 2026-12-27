process.env.NODE_ENV = 'test';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/config/db');
const { start } = require('../src/index');
const cloud = process.argv.includes('--cloud');
process.env.MODEL_MODE = cloud ? 'cloud' : (process.argv.includes('--local') || process.argv.includes('--offline-local')) ? 'local' : 'rule';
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
  const first = { version: 0, text: '我九点下课，帮我从北门取三个快递，别公开宿舍号' };
  await http(turn, null, first, randomUUID(), 401);
  await http(turn, p, first, null, 400);
  const key = randomUUID();
  const a = await http(turn, p, first, key);
  const { draftId, fields } = a.data;
  console.log('turn 1', draftId, a.traceId, a.data.mode, a.data.fallbackReason);
  assert.equal(fields.expressStation, '北门');
  assert.equal(fields.packageCount, 3);
  assert.ok(!fields.deadline && fields.hideDorm);
  assert.equal(a.data.phase, 'DRAFT');
  const get = '/v1/drafts/' + draftId;
  await http(get, x, null, null, 403);
  const second = { draftId, version: 1, text: '改成两件，图书馆门口，明天晚上十点前，十块钱' };
  await http(turn, x, second, randomUUID(), 403);
  const b = await http(turn, p, second, randomUUID());
  console.log(
    'turn 2',
    b.traceId,
    b.data.mode,
    b.data.phase,
    b.data.fallbackReason,
    b.data.conflicts,
  );
  assert.equal(b.data.phase, 'READY');
  assert.equal(b.data.fields.packageCount, 2);
  assert.equal(b.data.fields.rewardFen, 1000);
  assert.equal(b.data.fields.expressStation, '北门');
  assert.equal(b.data.fields.location, '图书馆门口');
  assert.ok(b.data.fields.hideDorm);
  assert.deepEqual((await http(turn, p, first, key)).data, a.data);
  await http(turn, p, second, key, 409);
  await http(turn, p, second, randomUUID(), 409);
  const c = await http(turn, p, { draftId, version: 2, patch: { rewardFen: null } }, randomUUID());
  assert.equal(c.data.phase, 'DRAFT');
  assert.deepEqual(c.data.missing, ['rewardFen']);
  assert.deepEqual((await http(get, p)).data, c.data);
  console.log('turn 3', c.traceId, c.data.phase, c.data.missing);
  process.env.MODEL_MODE = 'cloud';
  process.env.DEEPSEEK_API_KEY = '';
  const d = await http(turn, p, { draftId, version: 3, text: '改成三件' }, randomUUID());
  assert.equal(d.data.mode, 'rule');
  assert.equal(d.data.fallbackReason, 'NO_KEY');
  assert.equal(d.data.fields.packageCount, 3);
  assert.ok(d.data.card.editable.includes('rewardFen'));
  const patch = { draftId, version: 4, patch: { rewardFen: 888 } };
  const same = randomUUID();
  const both = await Promise.all([1, 2].map(() => http(turn, p, patch, same)));
  assert.deepEqual(both[0].data, both[1].data);
  assert.equal(both[0].data.version, 5);
  const race = await Promise.all(
    [1, 2].map((n) =>
      http(turn, p, { draftId, version: 5, patch: { packageCount: n } }, randomUUID(), 0),
    ),
  );
  assert.deepEqual(race.map((r) => r.code).sort(), [200, 409]);
  assert.equal((await http(get, p)).data.version, 6);
  assert.deepEqual(await counts(), before);
  console.log('passed', calls, 'requests, before=after', before);
  if (process.argv.includes('--local')) assert.deepEqual([a.data.mode,b.data.mode],['local','local']);
  if (process.argv.includes('--offline-local')) {
    for (const response of [a,b]) {
      assert.equal(response.data.mode,'rule');
      assert.equal(response.data.fallbackReason,'INVALID_OR_UNAVAILABLE');
    }
  }
  if (cloud) assert.deepEqual([a.data.mode, b.data.mode], ['cloud', 'cloud']);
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
    err.stack?.split('\n').find((s) => s.includes('d2-smoke.js:')),
  );
  process.exitCode = 1;
});
