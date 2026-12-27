const { view, schema } = require('../src/agent/workflow');
const { share, read } = require('../src/agent/handoff');
const task = {
  task_id: 8,
  publisher_id: 1,
  selected_helper_id: null,
  phase: 'OPEN',
  title: '代取',
  order_id: null,
  version: 2,
  snapshot: { fields: {} },
  people: [],
  invites: [{ id: 7, helper_id: 2 }],
};

test('only the invited account receives the invitation identifier', () => {
  expect(view(task, 2).card.actions).toEqual(['RESPOND']);
  expect(view(task, 3).invitationId).toBeNull();
  expect(view(task, 3).card.actions).toEqual(['APPLY']);
});
test('only publisher receives candidates and confirm button', () => {
  const t = {
    ...task,
    phase: 'PREVIEW',
    people: [{ helperId: 2, nickname: 'H' }],
    selected_helper_id: 2,
  };
  expect(view(t, 1).card.actions).toContain('CONFIRM_ORDER');
  expect(view(t, 2).candidates).toEqual([]);
  expect(() => view(t, 3)).toThrow();
});
test.each([{ role: 'PUBLISHER' }, { helperId: 2 }, { pickupCode: 'fake' }, { orderId: 2 }])(
  'reject injected fields %j',
  (extra) => {
    expect(
      schema.safeParse({ version: 2, action: 'APPLY', cardId: 't8-v2', ...extra }).success,
    ).toBe(false);
  },
);
test('handoff ciphertext is bound to order and authenticated', async () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-only'.repeat(5);
  try {
    let ciphertext;
    const q = async (sql, args) => {
      if (sql.startsWith('INSERT')) ciphertext = args[1];
      return [{ ciphertext }];
    };
    await share(q, 1, 'synthetic');
    expect(ciphertext.includes('synthetic')).toBe(false);
    expect(await read(q, 1)).toEqual({ pickupCode: 'synthetic' });
    await expect(read(q, 2)).rejects.toThrow();
    ciphertext[15] ^= 1;
    await expect(read(q, 1)).rejects.toThrow();
  } finally {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});

test('expired previews allow going back and cancelling but cannot create orders', () => {
  const { expired } = require('../src/agent/workflow');
  const past = '2000-01-01T00:00:00Z';
  expect(expired(past, 'BACK')).toBe(false);
  expect(expired(past, 'CANCEL')).toBe(false);
  expect(expired(past, 'CONFIRM_ORDER')).toBe(true);
  expect(expired('invalid', 'CONFIRM_ORDER')).toBe(true);
});

test('T08 only H can finish and only P can confirm', () => {
  const active = {...task, order_id: 3, selected_helper_id: 2, phase: 'ACCEPTED'};
  expect(view(active, 2).card.actions).toEqual(['FINISH']);
  expect(view(active, 1).card.actions).toEqual([]);
  const waiting = {...active, phase: 'PENDING_CONFIRM'};
  expect(view(waiting, 1).card.actions).toEqual(['CONFIRM_DONE']);
  expect(view(waiting, 2).card.actions).toEqual([]);
  expect(view({...waiting, phase:'COMPLETED'}, 1).card.actions).toEqual([]);
  expect(() => view(waiting, 3)).toThrow();
});
