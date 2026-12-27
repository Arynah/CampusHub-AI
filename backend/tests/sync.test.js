jest.mock('../src/config/db', () => ({ query: jest.fn() }));
const db = require('../src/config/db');
const { stream, encode, decode } = require('../src/agent/events');
const { schema } = require('../src/agent/chat');
const { measure, context } = require('../src/agent/metrics');
const fixtures = require('../scripts/sse-fixture');
const { EventEmitter } = require('node:events');

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});
function response() {
  const res = new EventEmitter();
  res.set = jest.fn();
  res.end = jest.fn();
  res.write = jest.fn(() => {
    res.headersSent = true;
    return true;
  });
  return res;
}
test('account-bound exact decimal cursors', () => {
  const actor = Number.MAX_SAFE_INTEGER;
  expect(decode(actor, encode(actor, 21))).toBe(21);
  expect(decode(3, encode(actor, 21))).toBeNull();
  expect(decode(actor, '-1')).toBeNull();
});
test('retention gap triggers reset and close stops polling', async () => {
  jest.useFakeTimers();
  const res = response();
  db.query.mockResolvedValue([{ head: 300, pos: 45 }]);
  await stream({ user: { userId: 1 }, get: () => encode(1, 1) }, res);
  expect(res.write).toHaveBeenCalledWith(fixtures.expired);
  res.emit('close');
  await jest.advanceTimersByTimeAsync(20000);
  expect(db.query).toHaveBeenCalledTimes(1);
});
test('idle heartbeat and token expiry', async () => {
  jest.useFakeTimers();
  const res = response();
  db.query.mockResolvedValue([]);
  await stream({ user: { userId: 1, exp: Date.now() / 1000 + 16 }, get: () => encode(1, 0) }, res);
  await jest.advanceTimersByTimeAsync(16000);
  expect(res.write).toHaveBeenCalledTimes(2);
  expect(res.end).toHaveBeenCalled();
});
test.each([' ', '取件码1234', '宿舍301室', 'a'.repeat(501)])('invalid message %#', (text) => {
  expect(schema.safeParse({ text }).success).toBe(false);
});
test('provider statistics are isolated and omit input', async () => {
  const spy = jest.spyOn(console, 'info').mockImplementation(() => {});
  await Promise.all([
    measure('a', async () => {
      context.getStore().tokens = 13;
      return { text: 'private' };
    }),
    measure('b', async () => ({ fallbackReason: 'NO_KEY' })),
  ]);
  const logs = spy.mock.calls.map(([line]) => JSON.parse(line));
  expect(logs.find((x) => x.traceId === 'a').tokens).toBe(13);
  expect(logs.find((x) => x.traceId === 'b')).toMatchObject({
    tokens: '不可用',
    fallbackReason: 'NO_KEY',
  });
  expect(JSON.stringify(logs)).not.toContain('private');
});
