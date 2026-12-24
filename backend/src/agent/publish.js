const { createHash } = require('node:crypto');
const { z } = require('zod');
const db = require('../config/db');
const Task = require('../models/task.model');
const { fail, shape, checkTime } = require('./policy');
const { containsSensitiveWord } = require('../middleware/sensitiveWordFilter');

const request = z.strictObject({
  action: z.enum(['PUBLISH', 'DISCARD']),
  version: z.int().positive(),
  cardId: z.string().min(1).max(128),
});

function taskData(fields, owner, now) {
  const parsed = z.strictObject(shape).safeParse(fields);
  if (!parsed.success) fail('请检查公开字段');
  const f = parsed.data;
  checkTime(f.deadline, now);
  if ([f.title, f.location, f.expressStation].some(s => !containsSensitiveWord(s).passed))
    fail('请修改公开信息');
  return {
    ...f, publisherId: owner, maxAcceptors: 1,
    reward: Math.floor(f.rewardFen / 100) + '.' + String(f.rewardFen % 100).padStart(2, '0'),
    deadline: new Date(Date.parse(f.deadline) + 28800000).toISOString().slice(0,19).replace('T',' '),
  };
}

async function publish(conn, owner, id, draft) {
  if (draft.phase !== 'READY' || draft.missing.length || draft.conflicts.length)
    fail('请补齐并确认草稿');
  const [[user]] = await conn.execute(
    'SELECT status,verification_status,credit_score FROM user WHERE user_id=? FOR SHARE',[owner]);
  if (user?.status !== 'ACTIVE' || user.verification_status !== 'VERIFIED' || !(user.credit_score >= 400))
    fail('账号不满足发布条件',403,'FORBIDDEN');
  const task = taskData(draft.fields, owner, Date.now());
  const { insertId: taskId } = await Task.create(task, conn);
  await conn.execute('INSERT INTO ai_flow(task_id,draft_id) VALUES(?,?)',[taskId,id]);
  await conn.execute('INSERT INTO ai_event(actor,kind,payload) VALUES(?,?,?)',
    [owner,'task.changed',JSON.stringify({taskId,version:1})]);
  const { title, ...fields } = z.strictObject(shape).parse(draft.fields);
  return { taskId, title, fields, phase:'OPEN', version:1, role:'PUBLISHER',
    orderId:null, invitationId:null, selectedHelperId:null, candidates:[],
    card:{schemaVersion:1,cardId:'t'+taskId+'-v1',kind:'PROGRESS',title,editable:[],actions:['INVITE','CANCEL']} };
}

async function act(owner,id,key,body) {
  const parsed = request.safeParse(body);
  if (!Number.isSafeInteger(id) || id < 1 || !key || !/^[a-zA-Z0-9._:-]{1,128}$/.test(key) || !parsed.success)
    fail('无效的草稿动作');
  const {action,version,cardId} = parsed.data;
  const digest = createHash('sha256').update(JSON.stringify([id,parsed.data])).digest('hex');
  const args = [owner,action,key];
  return db.transaction(async conn => {
    const [[row]] = await conn.execute('SELECT * FROM ai_draft WHERE id=? FOR UPDATE',[id]);
    if (!row) fail('草稿不存在',404,'NOT_FOUND');
    if (row.owner_id !== owner) fail('无权操作',403,'FORBIDDEN');
    await conn.execute('INSERT INTO ai_action(actor,verb,request_key,digest) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE digest=digest',[...args,digest]);
    const where = ' WHERE actor=? AND verb=? AND request_key=?';
    const [[prior]] = await conn.execute('SELECT digest,result FROM ai_action'+where+' FOR UPDATE',args);
    if (prior.digest !== digest) fail('请求键冲突',409,'KEY_CONFLICT');
    if (prior.result) return prior.result;
    const draft = row.snapshot;
    if (!['READY','DRAFT'].includes(draft.phase) || row.version !== version || draft.card.cardId !== cardId)
      fail('请重新获取草稿',409,'STALE_VERSION');
    const result = action === 'PUBLISH' ? await publish(conn,owner,id,draft)
      : {draftId:id,version:version+1,phase:'CANCELLED'};
    const json = JSON.stringify(result);
    await conn.execute('UPDATE ai_draft SET version=version+1,snapshot=? WHERE id=?',[json,id]);
    await conn.execute('UPDATE ai_action SET result=?'+where,[json,...args]);
    return result;
  });
}
module.exports = { act, taskData };
