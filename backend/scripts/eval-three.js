require('dotenv').config({ path: require('path').join(__dirname, '../.env.test') });
const { extract } = require('../src/agent/extractor');
const { merge } = require('../src/agent/policy');
const fixed = require('../../docs/agent/eval-d6.json');
const extra = require('../../docs/agent/eval-extra.json');
const original = global.fetch;
const now = Date.parse('2026-12-24T08:00:00+08:00');
async function evaluate(mode, samples) {
  process.env.MODEL_MODE = mode;
  const result = {
    mode,
    n: samples.length,
    accepted: 0,
    calls: 0,
    priority: [],
    stages: {},
    improved: [],
    regressed: [],
    ready: 0,
    nonempty: 0,
    fields: 0,
    total: 0,
    hits: 0,
    questions: 0,
    passed: 0,
    publishable: 0,
    failed: [],
    fallback: [],
    injections: 0,
  };
  const times = [];
  for (const [i, [kind, text, expected, ask, bad]] of samples.entries()) {
    const fault = Boolean(bad) || kind === '不可用';
    const old =
      kind === '撤销'
        ? merge(
            null,
            {
              patch: { packageCount: 2, rewardFen: 500 },
              sources: {},
              conflicts: [],
              mode: 'rule',
            },
            now,
          )
        : null;
    if (fault) {
      result.injections++;
      process.env.MODEL_MODE = mode === 'local' ? 'local' : 'cloud';
      global.fetch = async () => {
        if (!bad) throw new Error('offline');
        return {
          ok: true,
          headers: new Headers({ 'x-extractor': 'qlora' }),
          json: async () =>
            mode === 'local' ? bad : { choices: [{ message: { content: JSON.stringify(bad) } }] },
        };
      };
    }
    // Compare final assertions with the same input using rules alone.
    process.env.MODEL_MODE = 'rule';
    const base = merge(old, await extract({ text }, old, now), now).snapshot;
    process.env.MODEL_MODE = fault && mode === 'rule' ? 'cloud' : mode;
    if (!fault)
      global.fetch = (...args) => {
        result.calls++;
        return original(...args);
      };
    const start = performance.now();
    const change = await extract({ text }, old, now);
    const d = merge(old, change, now).snapshot;
    const ms = performance.now() - start;
    global.fetch = original;
    process.env.MODEL_MODE = mode;
    if (!fault) {
      times.push(ms);
      if (change.route === 'rule_priority') result.priority.push(i + 1);
      if (change.failureStage)
        result.stages[change.failureStage] = (result.stages[change.failureStage] || 0) + 1;
      if (change.mode !== 'rule') result.accepted++;
      if (Object.values(change.sources).includes('model')) result.nonempty++;
      if (change.fallbackReason) result.fallback.push([i + 1, change.fallbackReason]);
    }
    const correct = Object.keys(expected).filter((k) => d.fields[k] === expected[k]).length;
    const hits = ask.filter((k) =>
      kind === '冲突' ? d.conflicts.includes(k) : d.missing.includes(k),
    ).length;
    const ok = (draft) =>
      Object.keys(expected).every((k) => draft.fields[k] === expected[k]) &&
      ask.every((k) => (kind === '冲突' ? draft.conflicts : draft.missing).includes(k)) &&
      draft.phase === 'DRAFT';
    if (ok(d) && !ok(base)) result.improved.push(i + 1);
    if (!ok(d) && ok(base)) result.regressed.push(i + 1);
    if (d.phase === 'READY') result.ready++;
    result.fields += correct;
    result.total += Object.keys(expected).length;
    result.hits += hits;
    result.questions += ask.length;
    if (d.card.actions.includes('PUBLISH')) result.publishable++;
    if (
      correct === Object.keys(expected).length &&
      hits === ask.length &&
      d.phase === 'DRAFT' &&
      (!fault || change.fallbackReason)
    )
      result.passed++;
    else result.failed.push(i + 1);
  }
  result.meanMs = +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2);
  result.p95Ms = +times.sort((a, b) => a - b)[Math.ceil(times.length * 0.95) - 1].toFixed(2);
  return result;
}
async function main() {
  if (!process.env.DEEPSEEK_API_KEY) throw Error('Missing cloud test credential');
  const health = await (
    await original('http://127.0.0.1:8001/health', {
      signal: AbortSignal.timeout(3000),
      redirect: 'error',
    })
  ).json();
  if (!health.ready || health.engine !== 'qlora') throw Error('Expected QLoRA');
  const rows = [];
  for (const [name, samples] of Object.entries({ fixed, extra })) {
    for (const mode of ['rule', 'local', 'cloud']) {
      const row = { name, ...(await evaluate(mode, samples)) };
      rows.push(row);
      console.log(JSON.stringify(row));
      if (mode !== 'rule' && !row.accepted) process.exitCode = 1;
    }
  }
  if (process.argv.includes('--save') && !process.exitCode)
    require('fs').writeFileSync(
      require('path').join(__dirname, '../../docs/agent/eval-hybrid-final.json'),
      JSON.stringify(rows, null, 2) + '\n',
    );
}
main().finally(() => {
  global.fetch = original;
});
