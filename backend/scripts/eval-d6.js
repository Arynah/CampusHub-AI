require('dotenv').config({ path: require('path').join(__dirname, '../.env.test') });
const { extract } = require('../src/agent/extractor');
const { merge } = require('../src/agent/policy');
const samples = require('../../docs/agent/eval-d6.json');
const original = global.fetch;
const originalKey = process.env.DEEPSEEK_API_KEY;
async function main() {
  const cloud = process.argv.includes('--cloud');
  const stats = {
    samples: 0,
    fields: 0,
    total: 0,
    hits: 0,
    questions: 0,
    success: 0,
    cloud: 0,
    injected: 0,
    failures: [],
    publishable: 0,
  };
  const start = performance.now();
  for (const [kind, text, expected, ask, bad] of samples) {
    const fault = bad || kind === '不可用';
    process.env.MODEL_MODE = cloud || fault ? 'cloud' : 'rule';
    global.fetch = original;
    if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    if (fault) {
      stats.injected++;
      process.env.DEEPSEEK_API_KEY ||= 'fixture';
      global.fetch = async () => {
        if (!bad) throw new Error('offline');
        return {
          ok: true,
          json: async () => ({ choices: [{ message: { content: JSON.stringify(bad) } }] }),
        };
      };
    }
    const now = Date.parse('2026-12-24T08:00:00+08:00');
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
    const change = await extract({ text }, old, now);
    const d = merge(old, change, now).snapshot;
    const correct = Object.keys(expected).filter((k) => d.fields[k] === expected[k]).length;
    const hits = ask.filter((k) =>
      kind === '冲突' ? d.conflicts.includes(k) : d.missing.includes(k),
    ).length;
    stats.fields += correct;
    stats.total += Object.keys(expected).length;
    stats.hits += hits;
    stats.questions += ask.length;
    if (change.mode === 'cloud') stats.cloud++;
    stats.samples++;
    if (d.card.actions.includes('PUBLISH')) stats.publishable++;
    if (
      correct === Object.keys(expected).length &&
      hits === ask.length &&
      d.phase === 'DRAFT' &&
      (!fault || change.fallbackReason)
    )
      stats.success++;
    else stats.failures.push(stats.samples);
  }
  console.log({
    ...stats,
    meanMs: Math.round(((performance.now() - start) * 100) / stats.samples) / 100,
  });
}
main().finally(() => {
  global.fetch = original;
});
