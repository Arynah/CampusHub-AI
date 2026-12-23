// Start our own listener so HTTP writes cannot accidentally target a dev service.
process.env.NODE_ENV = 'test';
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../src/config/db');
const { start } = require('../src/index');

let requests = 0;
async function request(route, status, token, body) {
  const res = await fetch('http://127.0.0.1:3100/api' + route, {
    method: body ? 'POST' : 'GET',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  assert.equal(res.status, status, route + ' HTTP ' + res.status);
  assert.equal(result.code, status === 201 ? 200 : status);
  if (route.startsWith('/v1/')) assert.ok(result.traceId);
  requests++;
  return result;
}

async function accounts() {
  const file = path.resolve(__dirname, '../.env.smoke');
  const roles = ['P', 'H', 'X'];
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, roles.map(role => role + '=' + randomBytes(24).toString('hex')).join('\n'),
      { flag: 'wx', mode: 0o600 });
  }
  const passwords = require('dotenv').parse(fs.readFileSync(file));
  const actors = {};
  for (const [i, role] of roles.entries()) {
    const studentId = '99000000' + (i + 1);
    const password = passwords[role];
    assert.ok(password);
    const [existing] = await db.query('SELECT user_id FROM user WHERE student_id=?', [studentId]);
    if (!existing) {
      await request('/users/register', 201, null, {
        studentId, password, nickname: '演示' + role, college: '测试学院',
        campus: '示例校区', gender: '女', enrollmentYear: 2026,
      });
    }
    const { data } = await request('/auth/login', 200, null, { studentId, password });
    const { data: profile } = await request('/users/profile', 200, data.token);
    assert.equal(profile.userId, data.user.userId);
    assert.equal(profile.studentId, studentId);
    assert.equal(profile.role, 'USER');
    const example = require('../../shared/contracts/v1/examples/login.json');
    assert.deepEqual(Object.keys(data.user).sort(), Object.keys(example.data.user).sort());
    assert.ok(!/password/i.test(JSON.stringify([profile, data.user])));
    actors[role] = { id: profile.userId, token: data.token };
    console.log(role, 'userId', profile.userId, existing ? 'reused' : 'registered');
  }
  return actors;
}

async function rollbackProbe(owner) {
  const marker = randomUUID();
  const lookup = 'SELECT task_id FROM task WHERE title=?';
  const rollback = new Error('expected rollback');
  await assert.rejects(db.transaction(async conn => {
    await conn.execute("INSERT INTO task (publisher_id, title, category) VALUES (?, ?, 'OTHER')", [owner, marker]);
    const [rows] = await conn.execute(lookup, [marker]);
    assert.equal(rows.length, 1);
    throw rollback;
  }), err => err === rollback);
  assert.equal((await db.query(lookup, [marker])).length, 0);
  console.log('rollback: 1 inside, 0 after');
}

async function verify() {
  const [info] = await db.query('SELECT DATABASE() AS db, VERSION() AS version');
  assert.equal(info.db, 'campushub_ai_v3_test');
  console.log(info);
  await request('/ping', 200);
  await request('/users/profile', 401);
  await request('/v1/tasks', 401);
  await request('/v1/tasks', 401, 'invalid');
  const { P, H, X } = await accounts();
  await request('/auth/login', 401, null, { studentId: '990000001', password: randomUUID() });
  await request('/v1/tasks?scope=invalid', 400, X.token);
  const other = await request('/users/' + P.id, 200, X.token);
  assert.ok(!/studentId|dormitory|contact|password/i.test(JSON.stringify(other.data)));

  const title = 'D1 北门代取两件快递';
  const [existing] = await db.query(
    "SELECT task_id FROM task WHERE publisher_id=? AND status='OPEN' AND title=?", [P.id, title]);
  const taskId = existing?.task_id ?? (await request('/tasks', 201, P.token, {
    title, category: 'ERRAND', subType: 'EXPRESS', expressStation: '北门', location: '图书馆门口',
    packageCount: 2, reward: 10, pickupCode: randomUUID(), publisherId: X.id,
  })).data.taskId;
  const legacy = await request('/tasks?keyword=D1', 200, H.token);
  const detail = await request('/tasks/' + taskId, 200);
  assert.ok(legacy.data.records.some(t => t.taskId === taskId && t.publisherId === P.id));
  assert.ok(!/pickup_?code|dormitory|student_?id/i.test(JSON.stringify([legacy, detail])));
  const list = await request('/v1/tasks?scope=public', 200, H.token);
  assert.deepEqual(list.data.items.find(t => t.taskId === taskId), { taskId, title, phase: 'OPEN', version: 1 });
  for (const actor of [P, X]) {
    const mine = await request('/v1/tasks?scope=mine&userId=' + P.id, 200, actor.token);
    assert.equal(mine.data.items.some(t => t.taskId === taskId), actor === P);
  }
  console.log('public taskId', taskId, 'traceId', list.traceId);
  await rollbackProbe(P.id);
  console.log(requests, 'HTTP checks passed');
}

async function main() {
  let server;
  try {
    server = await start();
    await verify();
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
  }
}
main().catch(err => {
  console.error('Smoke failed', err.code || 'ERROR', err.stack?.split('\n').find(line => line.includes('smoke.js:')));
  process.exitCode = 1;
});
