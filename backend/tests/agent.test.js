const { validate, merge } = require('../src/agent/policy');
const { extract } = require('../src/agent/extractor');
const now = Date.parse('2026-12-22T08:30:00+08:00');
const original = global.fetch;
const initial = '我九点下课，帮我从北门取三个快递，别公开宿舍号';
async function apply(value, old) {
  const body = validate(
    {
      version: old?.version || 0,
      ...(old && { draftId: 1 }),
      ...(typeof value === 'string' ? { text: value } : { patch: value }),
    },
    'test-key',
  );
  const next = merge(old, await extract(body, old, now), now);
  return { ...next, version: next.snapshot.version };
}
beforeEach(() => {
  process.env.MODEL_MODE = 'rule';
  global.fetch = jest.fn();
});
afterEach(() => {
  global.fetch = original;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.MODEL_MODE;
});

test('T01 preserves station and privacy, updates quantity, clears amount', async () => {
  const one = await apply(initial);
  expect(one.snapshot.fields).toMatchObject({
    packageCount: 3,
    deadline: null,
    expressStation: '北门',
    hideDorm: true,
  });
  const two = await apply('改成两个，图书馆门口，晚上十点前，十块钱', one);
  expect(two.snapshot).toMatchObject({
    phase: 'READY',
    fields: {
      packageCount: 2,
      rewardFen: 1000,
      expressStation: '北门',
      location: '图书馆门口',
      hideDorm: true,
      deadline: '2026-12-22T14:00:00.000Z',
    },
  });
  const three = await apply('钱先不定', two);
  expect(three.snapshot).toMatchObject({ version: 3, phase: 'DRAFT', missing: ['rewardFen'] });
  expect(three.snapshot.card.actions).not.toContain('PUBLISH');
  expect(global.fetch).not.toHaveBeenCalled();
});
test('clock minutes do not set a reward', async () => {
  const a = await apply('明天晚上十点30分前送到图书馆');
  expect(a.snapshot.fields.deadline).toBe('2026-12-23T14:30:00.000Z');
  expect(a.snapshot.fields.rewardFen).toBeNull();
});
test('ambiguous category asks a question', async () => {
  expect((await apply('我受伤了，需要帮忙')).snapshot.card.title).toContain('是否代取');
});
test('conflicting counts block readiness until user correction', async () => {
  const a = await apply('北门，两个还是三个快递');
  expect(a.snapshot.conflicts).toContain('packageCount');
  expect(a.snapshot.fields.packageCount).toBeNull();
  const b = await apply({ packageCount: 2 }, a);
  expect(b.snapshot.conflicts).toEqual([]);
  expect(b.sources.packageCount).toBe('user');
});
test('manual mode can complete a draft and withdraw a required field', async () => {
  const draft = await apply({
    subType: 'EXPRESS',
    expressStation: '北门',
    location: '图书馆',
    packageCount: 1,
    rewardFen: 999,
    deadline: '2026-12-22T12:00:00+08:00',
    title: '代取书籍',
  });
  expect(draft.snapshot.phase).toBe('READY');
  expect((await apply({ location: null }, draft)).snapshot.missing).toEqual(['location']);
  expect(draft.snapshot.fields.title).toBe('代取书籍');
});
test.each([
  '昨天十点前',
  '今天早上七点前',
  '报酬负十元',
  '-5元',
  '0件',
  '1.5件',
  '9999件',
  '0.001元',
  '取件码是虚构的',
  '送到三栋502室',
  '宿舍号是502',
  '我的手机号是测试数据',
])('reject invalid or sensitive text %s', async (text) => {
  process.env.MODEL_MODE = 'cloud';
  await expect(apply(text)).rejects.toMatchObject({ statusCode: 400 });
  expect(global.fetch).not.toHaveBeenCalled();
});
test.each([
  { packageCount: 0 },
  { rewardFen: 1.1 },
  { rewardFen: -1 },
  { hideDorm: 'false' },
  { action: 'PUBLISH' },
  { ownerId: 8 },
  { pickupCode: 'redacted' },
  { deadline: '2026-01-01T00:00:00Z' },
  { deadline: '2030-01-01T00:00:00Z' },
  { location: '2栋123室' },
])('reject bad patch %j', async (patch) => {
  await expect(apply(patch)).rejects.toMatchObject({ statusCode: 400 });
});
test.each([
  { version: 1, text: 'x' },
  { version: 0, text: 'x', patch: {} },
  { version: 0, patch: {} },
  { version: 0, text: 'x', actor: 4 },
  { version: 0, draftId: 1, text: 'x' },
])('strict turn %j', (body) => {
  expect(() => validate(body, 'a')).toThrow();
});

describe('cloud boundary', () => {
  const empty = { set: {}, evidence: {}, clear: [], conflicts: [] };
  function reply(value) {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: value } }] }),
    });
  }
  beforeEach(() => {
    process.env.MODEL_MODE = 'cloud';
    process.env.DEEPSEEK_API_KEY = 'mock';
  });
  test('only grounded evidence is accepted and private context stays local', async () => {
    reply(
      JSON.stringify({ ...empty, set: { location: '图书馆' }, evidence: { location: '图书馆' } }),
    );
    const old = await apply({ title: '自定义标题', packageCount: 1 });
    const a = await apply('我受伤了，图书馆见面', old);
    expect(a.snapshot.mode).toBe('cloud');
    expect(a.sources.location).toBe('model');
    const body = global.fetch.mock.calls[0][1].body;
    expect(body).not.toMatch(/受伤|自定义标题|ownerId|draftId/);
  });
  test('unconfirmed proposal cannot silently replace a manual field', async () => {
    const draft = await apply({ location: '北门' });
    reply(
      JSON.stringify({ ...empty, set: { location: '图书馆' }, evidence: { location: '图书馆' } }),
    );
    const a = await apply('我路过图书馆', draft);
    expect(a.snapshot.fields.location).toBe('北门');
    expect(a.snapshot.conflicts).toContain('location');
  });
  test('timeout preserves draft', async () => {
    global.fetch.mockRejectedValue(Object.assign(new Error(), { name: 'TimeoutError' }));
    const old = await apply({ expressStation: '北门' });
    const a = await apply('改成两件', old);
    expect(a.snapshot).toMatchObject({
      fallbackReason: 'TIMEOUT',
      mode: 'rule',
      fields: { packageCount: 2, expressStation: '北门' },
    });
  });
  test.each([
    'invalid',
    JSON.stringify({ ...empty, action: 'PUBLISH' }),
    JSON.stringify({ ...empty, set: { ownerId: 3 } }),
    JSON.stringify({ ...empty, set: { rewardFen: 100 }, evidence: { rewardFen: '三个' } }),
    JSON.stringify({
      ...empty,
      set: { deadline: '2026-12-22T09:00:00+08:00' },
      evidence: { deadline: '九点下课' },
    }),
    JSON.stringify({ ...empty, clear: ['location'], evidence: { location: '北门' } }),
  ])('unsupported proposal falls back %s', async (content) => {
    reply(content);
    const a = await apply(initial);
    expect(a.snapshot).toMatchObject({
      mode: 'rule',
      fields: { packageCount: 3, deadline: null },
      phase: 'DRAFT',
    });
    expect(a.snapshot.fallbackReason).toBeTruthy();
  });
});

test('修改件数不覆盖取件点，随后可删除件数', async () => {
  const changed = await apply('从三件改成两件', await apply(initial));
  expect(changed.snapshot.fields).toMatchObject({ expressStation: '北门', packageCount: 2 });
  const cleared = await apply('删掉件数', changed);
  expect(cleared.snapshot.fields.packageCount == null).toBe(true);
});
