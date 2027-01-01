// Optional Node 24 smoke probe. Requires the companion Harmony sources, never loaded by npm start.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { Parser, messages } from '../../harmony/entry/src/main/ets/services/Events.ts';

const smoke = process.argv[1];
assert.match(smoke, /d[56]-smoke\.js$/);
// Resolve ArkTS's extensionless Draft import only during the client module load.
const hook = registerHooks({
  resolve(name, context, next) {
    return next(name === './Draft' ? './Draft.ts' : name, context);
  },
});
const { verify } = await import('../../harmony/entry/src/main/ets/services/Workflow.ts');
hook.deregister();

const original = global.fetch;
const phases = new Set();
let cards = 0, threads = 0, events = 0;
global.fetch = async (url, options) => {
  const response = await original(url, options);
  if (!response.ok) return response;
  if (url.endsWith('/events')) {
    const parser = new Parser();
    const decoder = new TextDecoder();
    const stream = response.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        for (const hint of parser.feed(decoder.decode(chunk, { stream: true }))) {
          events++;
          phases.add(hint.kind);
        }
        controller.enqueue(chunk);
      },
    }));
    return new Response(stream, { headers: response.headers, status: response.status });
  }
  const data = (await response.clone().json()).data;
  if (data?.taskId && data.card) {
    verify(data, data.taskId);
    cards++;
    phases.add(data.phase);
  }
  if (url.endsWith('/messages')) {
    const list = data.items ?? [data];
    assert.equal(messages(Number(url.split('/').at(-2)), list).length, list.length);
    threads++;
  }
  return response;
};

process.on('exit', code => {
  if (code) return;
  console.log({ cards, threads, events, phases: [...phases] });
  assert.ok(cards > 0);
  if (smoke.endsWith('d5-smoke.js')) {
    assert.ok(threads > 0 && events > 0 && phases.has('message.created') && phases.has('task.changed'));
  } else {
    assert.ok(phases.has('PENDING_CONFIRM') && phases.has('COMPLETED'));
  }
});
