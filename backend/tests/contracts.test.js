const path = require('node:path');
const fs = require('node:fs');
const fixture = name => JSON.parse(fs.readFileSync(
  path.resolve(__dirname, '../../shared/contracts/v1/examples', name + '.json'), 'utf8'));

test('D1 offline cards follow the v1 phase order and whitelist', () => {
  const phases = ['DRAFT', 'READY', 'OPEN', 'CHOOSING', 'PREVIEW', 'ACCEPTED', 'PENDING_CONFIRM', 'COMPLETED'];
  expect(fixture('DRAFT')).toEqual(require('../../shared/examples/draft.json'));
  const kinds = ['CLARIFY', 'PUBLISH_PREVIEW', 'PROGRESS', 'CANDIDATES', 'ORDER_PREVIEW',
    'PROGRESS', 'PROGRESS', 'PROGRESS'];
  phases.forEach((phase, i) => {
    const { data } = fixture(phase);
    expect(data.phase).toBe(phase);
    expect(data.card.kind).toBe(kinds[i]);
    expect(data.card.schemaVersion).toBe(1);
    expect(data.version).toBe(i < 2 ? i + 1 : i - 1);
    if (i >= 2) expect(data.orderId).toBe(i < 5 ? null : 91);
    expect(JSON.stringify(data)).not.toMatch(/pickup_?code|password|student_?id/i);
  });
  expect(fixture('tasks').data.items[0].taskId).toBe(fixture('OPEN').data.taskId);
  expect(fixture('403').code).toBe(403);
  expect(fixture('409').reason).toBe('STALE_VERSION');
});
