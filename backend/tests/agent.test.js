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

test('labelled pickup and delivery fields survive punctuation normalization', async () => {
  const result = await apply('取件站：北门，交接点：图书馆，3件');
  expect(result.snapshot.fields).toMatchObject({
    expressStation: '北门',
    location: '图书馆',
    packageCount: 3,
  });
});

describe('local QLoRA', () => {
  beforeEach(() => {
    process.env.MODEL_MODE = 'local';
    process.env.DEEPSEEK_API_KEY = 'unused-test-key';
  });

  test('accepts grounded candidates from loopback without credentials', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      headers: new Headers({ 'x-extractor': 'qlora' }),
      json: async () => ({
        set: { packageCount: 2 },
        clear: [],
        conflicts: [],
        evidence: { packageCount: '两件' },
      }),
    });
    const result = await apply('两件');
    expect(result.snapshot.mode).toBe('local');
    expect(result.sources.packageCount).toBe('model');
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:8001/extract');
    expect(options.redirect).toBe('error');
    expect(Object.keys(options.headers)).toEqual(['Content-Type']);
    expect(JSON.parse(options.body)).toEqual({ text: '两件', fields: {}, question: '' });
  });

  test.each(['wrong-engine', 'timeout', '502', 'invalid', 'ungrounded'])(
    'falls back without cloud: %s',
    async (kind) => {
      global.fetch.mockImplementation(async () => {
        if (kind === 'timeout') throw Object.assign(new Error(), { name: 'TimeoutError' });
        return {
          ok: kind !== '502',
          status: 502,
          headers: new Headers({ 'x-extractor': kind === 'wrong-engine' ? 'rules' : 'qlora' }),
          json: async () =>
            kind === 'invalid'
              ? { action: 'PUBLISH' }
              : {
                  set: { packageCount: kind === 'ungrounded' ? 5 : 2 },
                  clear: [],
                  conflicts: [],
                  evidence: { packageCount: '两件' },
                },
        };
      });
      const result = await apply('两件');
      expect(result.snapshot.mode).toBe('rule');
      expect(result.snapshot.fields.packageCount).toBe(2);
      expect(result.snapshot.fallbackReason).toBeTruthy();
      expect(global.fetch).toHaveBeenCalledTimes(1);
    },
  );

  test('manual patches and private inputs never reach the model', async () => {
    await apply({ packageCount: 2 });
    await expect(apply('取件码请保密')).rejects.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe.each(['local', 'cloud'])('hybrid routing %s', (engine) => {
  beforeEach(() => {
    process.env.MODEL_MODE = engine;
    process.env.DEEPSEEK_API_KEY = 'unused-test-key';
  });
  test.each([
    [
      '从南门拿四件快递，送到体育馆',
      { packageCount: 4, expressStation: '南门', location: '体育馆' },
      [],
    ],
    [
      '取件站：北门，交接点：图书馆，3件',
      { expressStation: '北门', location: '图书馆', packageCount: 3 },
      [],
    ],
    ['删除金额，改成三件', { rewardFen: null, packageCount: 3 }, []],
    ['五件，七件，八元', { rewardFen: 800 }, ['packageCount']],
    ['从西门取快递，从东门取快递，三件', { packageCount: 3 }, ['expressStation']],
    ['金额先不定，删除数量', { rewardFen: null, packageCount: null }, []],
    ['清空报酬，五元，改成三件', { packageCount: 3 }, ['rewardFen']],
  ])('keeps all grounded clauses: %s', async (text, expected, conflicts) => {
    const prior = await apply({ packageCount: 2, rewardFen: 500 });
    const result = await apply(text, prior);
    expect(result.snapshot.fields).toMatchObject(expected);
    expect(result.snapshot.conflicts).toEqual(conflicts);
    expect(result.snapshot.fallbackReason).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });
  test('unknown clause can still contribute a field without overriding withdrawal', async () => {
    const answer = {
      set: { location: '图书馆' },
      evidence: { location: '图书馆' },
      clear: [],
      conflicts: ['rewardFen'],
    };
    global.fetch.mockResolvedValue({
      ok: true,
      headers: new Headers({ 'x-extractor': 'qlora' }),
      json: async () =>
        engine === 'local'
          ? answer
          : { choices: [{ message: { content: JSON.stringify(answer) } }] },
    });
    const result = await apply('删除金额，图书馆碰面吧', await apply({ rewardFen: 500 }));
    expect(result.snapshot.fields).toMatchObject({ rewardFen: null, location: '图书馆' });
    expect(result.sources.location).toBe('model');
    expect(result.snapshot.mode).toBe(engine);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
  test('unlabelled locations never trigger the two-role shortcut', async () => {
    const result = await apply('北门和图书馆，三件');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result.snapshot.fields.location).toBeNull();
    expect(result.snapshot.fields.expressStation).toBeNull();
  });
  test('a spurious model conflict cannot erase an explicit single amount', async () => {
    const answer = { set: {}, clear: [], evidence: {}, conflicts: ['rewardFen'] };
    global.fetch.mockResolvedValue({
      ok: true, headers: new Headers({ 'x-extractor': 'qlora' }),
      json: async () => engine === 'local' ? answer : { choices: [{message:{content:JSON.stringify(answer)}}] },
    });
    const result = await apply('十块钱');
    expect(result.snapshot.fields.rewardFen).toBe(1000);
    expect(result.snapshot.conflicts).toEqual([]);
  });
  test('negated withdrawal does not clear prior amount', async () => {
    const result = await apply('不要删除金额', await apply({ rewardFen: 500 }));
    expect(result.snapshot.fields.rewardFen).toBe(500);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('D7 station roles and negated edits', () => {
  test.each(['菜鸟驿站', '快递站'])('standalone %s supplies pickup', async station => {
    const result = await apply(station + '，两件，五元');
    expect(result.snapshot.fields).toMatchObject({ expressStation: station, packageCount: 2 });
  });
  test.each(['rule', 'local', 'cloud'])('%s preserves both places until clarified', async engine => {
    process.env.MODEL_MODE = engine;
    const fields = { expressStation: '北门', location: '图书馆' };
    const next = await apply('菜鸟驿站，改成两件', await apply(fields));
    expect(next.snapshot.fields).toMatchObject({ ...fields, packageCount: 2 });
    expect(next.snapshot.conflicts).toContain('expressStation');
    expect(next.snapshot.phase).toBe('DRAFT');
    expect(global.fetch).not.toHaveBeenCalled();
    const resolved = await apply('从菜鸟驿站取', next);
    expect(resolved.snapshot.fields.expressStation).toBe('菜鸟驿站');
    expect(resolved.snapshot.conflicts).not.toContain('expressStation');
  });
  test.each(['送到快递站', '送到 快递站'])('%s stays a destination', async text => {
    const result = await apply(text, await apply({ expressStation: '北门' }));
    expect(result.snapshot.fields).toMatchObject({ expressStation: '北门', location: '快递站' });
  });
  test.each(['不用修改金额为十元', '不要把金额清空', '不要取消代取'])('%s', async phrase => {
    const fields = { rewardFen: 500, subType: 'EXPRESS' };
    const next = await apply(phrase + '，改成两件', await apply(fields));
    expect(next.snapshot.fields).toMatchObject({ ...fields, packageCount: 2 });
  });
});

describe('D7 edits to a complete draft', () => {
  const fields = {
    subType: 'EXPRESS', expressStation: '北门', location: '图书馆',
    rewardFen: 500, packageCount: 2, deadline: '2026-12-22T09:00:00.000Z',
  };
  test.each([
    ['地点改一下，还没想好', ['expressStation', 'location']],
    ['时间改到下午，几点再定', ['deadline']],
    ['金额改一下', ['rewardFen']],
    ['交接点换一下', ['location']],
    ['数量改一下', ['packageCount']],
  ])('%s blocks preview', async (text, keys) => {
    const old = await apply(fields);
    expect(old.snapshot.phase).toBe('READY');
    const result = await apply(text, old);
    expect(result.snapshot.fields).toMatchObject(fields);
    expect(result.snapshot.phase).toBe('DRAFT');
    expect(result.snapshot.conflicts.sort()).toEqual(keys.sort());
  });
  test.each([
    ['三元五角', 350], ['3元5角6分', 356], ['五毛二分', 52],
    ['3块5毛', 350], ['八角', 80], ['两元五分', 205],
  ])('converts %s to cents', async (text, expected) => {
    const result = await apply('报酬改成' + text, await apply(fields));
    expect(result.snapshot.fields.rewardFen).toBe(expected);
    expect(result.snapshot.conflicts).toEqual([]);
  });
  test('clarification releases preview and clock minutes do not affect reward', async () => {
    const pending = await apply('时间改到下午', await apply(fields));
    const result = await apply('时间改到下午三点30分', pending);
    expect(result.snapshot.fields.deadline).toBe('2026-12-22T07:30:00.000Z');
    expect(result.snapshot.fields.rewardFen).toBe(500);
    expect(result.snapshot.phase).toBe('READY');
  });
  test('public landmark is retained but arbitrary text stays private', async () => {
    const { safeText } = require('../src/agent/extractor');
    expect(safeText('送到博物馆南门隐私样例')).toBe('送到博物馆南门');
    await expect(apply('送到博物馆南门宿舍101室')).rejects.toThrow();
    const result = await apply('送往博物馆南门', await apply(fields));
    expect(result.snapshot.fields.location).toBe('博物馆南门');
  });
});

describe('D7 model handoff regressions', () => {
  const vocab = require('../../shared/contracts/v1/model-public-words.json');
  const { safeText } = require('../src/agent/extractor');
  const fields = {
    subType: 'EXPRESS', expressStation: '北门', location: '博物馆南门',
    packageCount: 3, rewardFen: 800, deadline: '2026-12-23T09:00:00.000Z',
  };
  const originalVersion = process.env.LOCAL_PUBLIC_WORDS;
  afterEach(() => {
    if (originalVersion === undefined) delete process.env.LOCAL_PUBLIC_WORDS;
    else process.env.LOCAL_PUBLIC_WORDS = originalVersion;
  });
  test.each(vocab.examples)('mask $input for both protocols', ({ input, legacy, expanded }) => {
    expect(safeText(input, vocab.baseVersion)).toBe(legacy);
    expect(safeText(input, vocab.version)).toBe(expanded);
    expect(safeText(input, 'unknown')).toBe(legacy);
  });
  test.each(vocab.reject)('sensitive example blocked before model %s', async text => {
    process.env.MODEL_MODE = 'local';
    await expect(apply(text)).rejects.toThrow();
    expect(global.fetch).not.toHaveBeenCalled();
  });
  test.each([undefined, 'public-v2'])('local request uses one version for both fields and text %s', async version => {
    process.env.MODEL_MODE = 'local';
    if (version) process.env.LOCAL_PUBLIC_WORDS = version;
    else delete process.env.LOCAL_PUBLIC_WORDS;
    await apply('帮我送到校医院门口', await apply(fields));
    const request = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(request.fields.location).toBe(version ? '博物馆南门' : '…南门');
    expect(request.text).toBe(version ? '帮我送到校医院门口' : '帮我送到…门口');
  });
  test('withdrawal clears only the pickup location', async () => {
    const { snapshot } = await apply('删除原先填写的取件处', await apply(fields));
    expect(snapshot.fields).toMatchObject({ ...fields, expressStation: null });
    expect(snapshot.phase).toBe('DRAFT');
  });
  test('alternatives are not parcel counts', async () => {
    const { snapshot } = await apply('取货点有两个说法，我没定', await apply(fields));
    expect(snapshot.fields).toMatchObject(fields);
    expect(snapshot.conflicts).toContain('expressStation');
    expect(snapshot.phase).toBe('DRAFT');
  });
  test.each([['原来费用减掉三元', 500], ['加两元', 1000], ['不要减掉三元', 800], ['给六块半', 650]])(
    'money edit %s', async (text, amount) => {
      expect((await apply(text, await apply(fields))).snapshot.fields.rewardFen).toBe(amount);
    });
  test.each(['每件三元', '时间改到下午三点或者四点'])('unresolved edit %s', async text => {
    const { snapshot } = await apply(text, await apply(fields));
    expect(snapshot.fields).toMatchObject(fields);
    expect(snapshot.phase).toBe('DRAFT');
  });
  test('changing only the clock retains the original day', async () => {
    const { snapshot } = await apply('时间改到下午四点三刻', await apply(fields));
    expect(snapshot.fields.deadline).toBe('2026-12-23T08:45:00.000Z');
  });
});

describe('P0 unresolved edits block a complete preview', () => {
  const fields = {
    subType: 'EXPRESS', expressStation: '北门', location: '图书馆',
    packageCount: 3, rewardFen: 800, deadline: '2026-12-23T09:00:00.000Z',
  };
  test.each([
    ['取件点是东门还是西门', ['expressStation']],
    ['送到食堂或者体育馆', ['location']],
    ['交接点先缓一缓', ['location']],
    ['撤销刚才那个地址', ['expressStation', 'location']],
    ['把上一项撤销', ['expressStation', 'location', 'packageCount', 'rewardFen', 'deadline']],
    ['刚才那个费用作废', ['rewardFen']],
    ['报酬五或六元', ['rewardFen']],
    ['两到三件', ['packageCount']],
    ['取货位置还没决定', ['expressStation']],
  ])('%s preserves previously confirmed values', async (text, expected) => {
    const old = await apply(fields);
    expect(old.snapshot.phase).toBe('READY');
    const { snapshot } = await apply(text, old);
    expect(snapshot.phase).toBe('DRAFT');
    expect(snapshot.conflicts.sort()).toEqual(expected.sort());
    expect(snapshot.fields).toMatchObject(fields);
  });
  test.each(['local', 'cloud'])('separate clear edits survive ambiguity in %s mode', async mode => {
    process.env.MODEL_MODE = mode;
    const draft = await apply('交接点先等等，改成两件', await apply(fields));
    expect(global.fetch).not.toHaveBeenCalled();
    expect(draft.snapshot.fields).toMatchObject({ ...fields, packageCount: 2 });
    expect(draft.snapshot.phase).toBe('DRAFT');
    expect((await apply({ location: '食堂' }, draft)).snapshot.phase).toBe('READY');
  });
  test('explicit withdrawal clears only the named field', async () => {
    const { snapshot } = await apply('撤销报酬', await apply(fields));
    expect(snapshot.fields).toMatchObject({ ...fields, rewardFen: null });
    expect(snapshot.phase).toBe('DRAFT');
  });
  test.each(['不要撤销地点', '还是按原来的', '件数还是三件'])('unchanged %s', async text => {
    const { snapshot } = await apply(text, await apply(fields));
    expect(snapshot.phase).toBe('READY');
    expect(snapshot.fields).toMatchObject(fields);
  });
});
