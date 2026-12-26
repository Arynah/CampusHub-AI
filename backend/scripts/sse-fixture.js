// Test-only wire samples. No HTTP route or database access.
if (process.env.NODE_ENV !== 'test') throw new Error('NODE_ENV=test required');
const { frame } = require('../src/agent/events');
const event = (pos) => frame(1, pos, 'message.created', { taskId: 81, messageId: pos });
const cases = {
  duplicate: event(1) + event(1),
  gap: event(1) + event(3),
  expired: frame(1, 300, 'sync.reset', {}),
};
if (require.main === module) {
  const mode = process.argv[2];
  if (!Object.hasOwn(cases, mode)) throw new Error('Expected duplicate, gap or expired');
  process.stdout.write(cases[mode]);
}
module.exports = cases;
