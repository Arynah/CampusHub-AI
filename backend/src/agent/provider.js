const instruction = [
  '提取本轮快递代取修改。仅返回 JSON 对象 {"set":{},"clear":[],"evidence":{},"conflicts":[]}。',
  'set 只允许 expressStation、location（公开交接点）、packageCount（整数）、rewardFen（整数分）、deadline（逐字复制本轮时间原文，不推算日期或时区）。',
  '每个 set 和 clear 字段必须在 evidence 记录最新一句的逐字片段。clear 是明确撤回的字段名列表。conflicts 为冲突字段名列表。',
  '不要重述旧值，不猜测，不补全被遮盖内容。下课时间不是截止时间。不得生成身份、操作或确认。',
].join('');

async function propose(input, engine = 'cloud') {
  const metrics = require('./metrics').context.getStore();
  if (engine === 'local') {
    if (metrics) metrics.model = 'local-qlora';
    const response = await fetch('http://127.0.0.1:8001/extract', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error('HTTP_' + response.status);
    if (response.headers.get('x-extractor') !== 'qlora') throw new Error('WRONG_ENGINE');
    return response.json();
  }
  if (metrics) metrics.model = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key?.trim()) throw new Error('NO_KEY');
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
      thinking: { type: 'disabled' },
      response_format: { type: 'json_object' },
      max_tokens: 512,
      messages: [
        { role: 'system', content: instruction },
        { role: 'user', content: JSON.stringify(input) },
      ],
    }),
  });
  if (!response.ok) throw new Error('HTTP_' + response.status);
  const payload = await response.json();
  if (metrics && Number.isSafeInteger(payload.usage?.total_tokens)) metrics.tokens = payload.usage.total_tokens;
  return JSON.parse(payload.choices[0].message.content);
}
module.exports = { propose };
