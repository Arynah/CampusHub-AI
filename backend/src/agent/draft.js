const { createHash } = require('node:crypto');
const db = require('../config/db');
const { fail, validate, merge } = require('./policy');
const { extract } = require('./extractor');

function authorize(row, owner) {
  if (!row) fail('草稿不存在', 404, 'NOT_FOUND');
  if (row.owner_id !== owner) fail('无权访问此草稿', 403, 'FORBIDDEN');
  return row;
}

async function load(owner, id) {
  if (!Number.isSafeInteger(id) || id < 1) fail('草稿编号无效');
  const [row] = await db.query('SELECT * FROM ai_draft WHERE id=?', [id]);
  return authorize(row, owner);
}

function replay(row, digest) {
  if (row.digest !== digest) fail('同一请求键不能更改内容', 409, 'KEY_CONFLICT');
  return row.result;
}

function checkVersion(row, version) {
  if (!['READY','DRAFT'].includes(row.snapshot.phase) || row.version !== version) fail('草稿已更新，请获取最新内容', 409, 'STALE_VERSION');
}

async function turn(owner, key, request) {
  const body = validate(request, key);
  const digest = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const lookup = 'SELECT digest, result FROM ai_turn WHERE owner_id=? AND request_key=?';
  const [cached] = await db.query(lookup, [owner, key]);
  if (cached) return replay(cached, digest);

  // Never hold a transaction across the provider call. Recheck the snapshot under lock.
  const old = body.draftId ? await load(owner, body.draftId) : null;
  if (old && (!['READY','DRAFT'].includes(old.snapshot.phase) || old.version !== body.version)) {
    const [latest] = await db.query(lookup, [owner, key]);
    if (latest) return replay(latest, digest);
    checkVersion(old, body.version);
  }
  const change = await extract(body, old, Date.now());
  return db.transaction(async (conn) => {
    await conn.execute(
      'INSERT INTO ai_turn(owner_id,request_key,digest) VALUES(?,?,?) ON DUPLICATE KEY UPDATE digest=digest',
      [owner, key, digest],
    );
    const [[entry]] = await conn.execute(lookup + ' FOR UPDATE', [owner, key]);
    if (entry.result) return replay(entry, digest);
    let id = body.draftId;
    let current = null;
    if (id) {
      const [[row]] = await conn.execute('SELECT * FROM ai_draft WHERE id=? FOR UPDATE', [id]);
      current = authorize(row, owner);
      checkVersion(current, body.version);
    }
    const { snapshot, sources } = merge(current, change, Date.now());
    if (!id) {
      const [insert] = await conn.execute(
        'INSERT INTO ai_draft(owner_id,version,snapshot,sources) VALUES(?,1,JSON_OBJECT(),JSON_OBJECT())',
        [owner],
      );
      id = insert.insertId;
    }
    snapshot.draftId = id;
    snapshot.card.cardId = 'd' + id + '-v' + snapshot.version;
    const json = JSON.stringify(snapshot);
    await conn.execute(
      'UPDATE ai_draft SET version=?,snapshot=?,sources=? WHERE id=? AND owner_id=?',
      [snapshot.version, json, JSON.stringify(sources), id, owner],
    );
    await conn.execute('UPDATE ai_turn SET result=? WHERE owner_id=? AND request_key=?', [
      json,
      owner,
      key,
    ]);
    return snapshot;
  });
}

module.exports = { load, turn };
