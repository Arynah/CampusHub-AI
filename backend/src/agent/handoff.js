const crypto = require('node:crypto');
const { fail } = require('./policy');

function key(order) {
  return crypto.hkdfSync(
    'sha256',
    process.env.JWT_SECRET,
    String(order),
    'campushub-handoff-v1',
    32,
  );
}

async function share(q, order, code) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(order), iv);
  const data = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  const sealed = Buffer.concat([iv, cipher.getAuthTag(), data]);
  await q(
    'INSERT INTO ai_handoff(order_id,ciphertext) VALUES(?,?) ON DUPLICATE KEY UPDATE ciphertext=?',
    [order, sealed, sealed],
  );
  return { shared: true };
}

async function read(q, order) {
  const [row] = await q('SELECT ciphertext FROM ai_handoff WHERE order_id=?', [order]);
  if (!row) fail('尚未分享', 404, 'NOT_FOUND');
  const data = row.ciphertext;
  const cipher = crypto.createDecipheriv('aes-256-gcm', key(order), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  return {
    pickupCode: Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString(),
  };
}
module.exports = { share, read };
