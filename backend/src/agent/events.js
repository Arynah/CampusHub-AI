const db = require('../config/db');
const windowSize = 256;
const stride = 1000000000000n;
const encode = (actor, pos) => String(BigInt(actor) * stride + BigInt(pos));

function decode(actor, raw) {
  if (!raw || !/^\d{1,32}$/.test(raw)) return null;
  const id = BigInt(raw);
  return id / stride === BigInt(actor) ? Number(id % stride) : null;
}

// All writers take account locks in the same order, inside the business transaction.
async function append(q, actors, kind, payload) {
  for (const actor of [...new Set(actors)].sort((a, b) => a - b)) {
    await q(
      'INSERT INTO ai_cursor(actor,position_id) VALUES(?,1) ON DUPLICATE KEY UPDATE position_id=position_id+1',
      [actor],
    );
    const [{ position_id: pos }] = await q(
      'SELECT position_id FROM ai_cursor WHERE actor=? FOR UPDATE',
      [actor],
    );
    const event = await q('INSERT INTO ai_event(actor,kind,payload) VALUES(?,?,?)', [
      actor,
      kind,
      JSON.stringify(payload),
    ]);
    await q('INSERT INTO ai_feed(actor,position_id,event_id) VALUES(?,?,?)', [
      actor,
      pos,
      event.insertId,
    ]);
    if (pos > windowSize)
      await q('DELETE FROM ai_feed WHERE actor=? AND position_id<=?', [actor, pos - windowSize]);
  }
}

function frame(actor, pos, kind, data) {
  return (
    'id: ' + encode(actor, pos) + '\nevent: ' + kind + '\ndata: ' + JSON.stringify(data) + '\n\n'
  );
}
async function stream(req, res, next) {
  const actor = req.user.userId;
  let pos = decode(actor, req.get('Last-Event-ID'));
  let timer,
    heartbeat = Date.now();
  res.once('close', () => clearTimeout(timer));
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'X-Accel-Buffering': 'no',
    'Cache-Control': 'no-cache, no-store',
  });
  async function poll() {
    if (res.destroyed || res.writableEnded) return;
    if (req.user.exp && Date.now() >= req.user.exp * 1000) return res.end();
    try {
      // One consistent statement for live delivery, retention checks and reconnects.
      const rows = await db.query(
        `SELECT c.position_id AS head,f.position_id AS pos,e.kind,e.payload
        FROM ai_cursor c LEFT JOIN ai_feed f ON f.actor=c.actor AND f.position_id>?
        LEFT JOIN ai_event e ON e.seq=f.event_id AND e.actor=c.actor
        WHERE c.actor=? ORDER BY f.position_id LIMIT 32`,
        [pos ?? Number.MAX_SAFE_INTEGER, actor],
      );
      if (res.destroyed) return;
      const head = rows[0]?.head ?? 0;
      if (pos === null || pos > head || (head > pos && rows[0]?.pos !== pos + 1)) {
        pos = head;
        if (!res.write(frame(actor, pos, 'sync.reset', {}))) return res.end();
      } else {
        for (const row of rows) {
          if (!row.kind) break;
          if (row.pos !== pos + 1) {
            pos = null;
            break;
          }
          const { taskId, version, messageId } = row.payload;
          const data = row.kind === 'task.changed' ? { taskId, version } : { taskId, messageId };
          if (!res.write(frame(actor, row.pos, row.kind, data))) return res.end();
          pos = row.pos;
        }
      }
      if (!res.headersSent || Date.now() - heartbeat >= 15000) {
        heartbeat = Date.now();
        if (!res.write(': heartbeat\n\n')) return res.end();
      }
      timer = setTimeout(poll, pos < head ? 0 : 500);
    } catch (err) {
      if (res.destroyed) return;
      if (res.headersSent) return res.end();
      next(err);
    }
  }
  await poll();
}
module.exports = { append, stream, frame, decode, encode };
