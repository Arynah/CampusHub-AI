const { AsyncLocalStorage } = require('node:async_hooks');
const context = new AsyncLocalStorage();

async function measure(traceId, fn) {
  const started = performance.now();
  const metrics = { traceId, model: '不可用', tokens: '不可用', fallbackReason: '不可用' };
  return context.run(metrics, async () => {
    try {
      const result = await fn();
      metrics.fallbackReason = result.fallbackReason || null;
      return result;
    } finally {
      metrics.elapsedMs = Math.round(performance.now() - started);
      console.info(JSON.stringify(metrics));
    }
  });
}
module.exports = { measure, context };
