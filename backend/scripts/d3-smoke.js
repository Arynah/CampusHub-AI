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

  const create = async patch => (await http(turn,p,{version:0,patch},randomUUID())).data;
  const a = await create({subType:'EXPRESS',packageCount:2});
  const pathFor = d => '/v1/drafts/'+d.draftId+'/actions';
  const payload = d => ({version:d.version,cardId:d.card.cardId,action:'PUBLISH'});
  const send = (d,key=randomUUID(),status=200,user=p) =>
    http(pathFor(d),user,payload(d),key,status);
  const missing = await send(a,randomUUID(),400);
  const discard = {...payload(a),action:'DISCARD'};
  const dk = randomUUID();
  for(let i=0;i<2;i++)
    assert.equal((await http(pathFor(a),p,discard,dk)).data.phase,'CANCELLED');
  const b = await create({subType:'EXPRESS',packageCount:2,expressStation:'北门',
    location:'图书馆',rewardFen:101,deadline:new Date(Date.now()+86400000).toISOString()});
  assert.equal(b.phase,'READY');
  const patch = {draftId:b.draftId,version:b.version,patch:{rewardFen:102}};
  const c = (await http(turn,p,patch,randomUUID())).data;
  const stale = await send(b,randomUUID(),409);
  const forbidden = await send(c,randomUUID(),403,x);
  // Inject failure after the event insert, inside the real transaction.
  const transaction = db.transaction;
  const probe = randomUUID();
  try {
    db.transaction = callback => transaction(conn => callback({
      execute: async (sql,args) => {
        const result = await conn.execute(sql,args);
        if (sql.startsWith('INSERT INTO ai_event')) throw new Error('rollback probe');
        return result;
      },
    }));
    await send(c,probe,500);
  } finally {
    db.transaction = transaction;
  }
  assert.deepEqual(await counts(),before);
  assert.equal((await db.query('SELECT actor FROM ai_action WHERE request_key=?',[probe])).length,0);
  assert.equal((await http('/v1/drafts/'+c.draftId,p)).data.phase,'READY');
  await send({...c,card:b.card},randomUUID(),409);
  const keys = [randomUUID(),randomUUID()];
  const responses = await Promise.all(keys.map(k=>send(c,k,0)));
  assert.deepEqual(responses.map(r=>r.code).sort(),[200,409]);
  const idx = responses.findIndex(r=>r.code===200);
  const key = keys[idx], result = responses[idx].data;
  assert.equal(result.fields.rewardFen,102);
  assert.equal(result.orderId,null);
  const retries = await Promise.all([send(c,key),send(c,key)]);
  for(const r of retries) assert.deepEqual(r.data,result);
  await send(b,key,409);
  await send(c,key,403,x);
  await http(turn,p,{...patch,version:c.version},randomUUID(),409);
  const [row] = await db.query('SELECT reward,max_acceptors,pickup_code FROM task WHERE task_id=?',[result.taskId]);
  assert.equal(Number(row.reward),1.02);
  assert.equal(row.max_acceptors,1);
  assert.equal(row.pickup_code,null);
  await http('/tasks/'+result.taskId+'/accept',x,{},null,409);
  await http('/tasks/'+result.taskId+'/cancel',p,{},null,409);
  for (const route of ['/tasks/'+result.taskId,'/tasks','/v1/tasks?scope=mine']) {
    const res = await http(route,p);
    assert.doesNotMatch(JSON.stringify(res),/pickup_?code/i);
  }
  const [events] = await db.query("SELECT COUNT(*) AS n FROM ai_event WHERE JSON_EXTRACT(payload,'$.taskId')=?",[result.taskId]);
  assert.equal(events.n,1);
  const evidence = [
    ['missing','P',a,missing], ['stale','P',b,stale], ['forbidden','X',c,forbidden],
    ['publish','P',c,responses[idx]], ['retry','P',c,retries[0]],
  ].map(([name,actor,d,response]) => ({
    name,actor,path:pathFor(d),key:name==='retry'?'publish':name,body:payload(d),response,
  }));
  if (process.argv.includes('--evidence')) {
    fs.writeFileSync(path.resolve(__dirname,'../../docs/agent/day3-results.json'),
      JSON.stringify(evidence,null,2)+'\n');
  }
  const after = await counts();
  assert.equal(after.tasks-before.tasks,1);
  assert.equal(after.orders-before.orders,0);
  console.log(calls,'requests',before,after,'taskId',result.taskId);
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
    err.stack?.split('\n').find((s) => s.includes('d3-smoke.js:')),
  );
  process.exitCode = 1;
});
