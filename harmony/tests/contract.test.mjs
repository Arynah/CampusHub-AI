import test from 'node:test'
import assert from 'node:assert/strict'
import { matches, taskLabel, decode, sessionOf, summaries } from '../entry/src/main/ets/services/Contract.ts'

function ok(data) {
  return decode(200, JSON.stringify({ code: 200, data }))
}

test('registration accepts HTTP 201 with code 200', () => {
  assert.equal(decode(201, '{"code":200,"data":{}}').code, 200)
})
test('login selects only identity and token', () => {
  assert.deepEqual(sessionOf(ok({ token: 'mock', user: { userId: 7, nickname: 'P', extra: 0 } })),
    { userId: 7, nickname: 'P', token: 'mock' })
})
test('invalid login payload is rejected', () => {
  assert.throws(() => sessionOf(ok({ user: { userId: 7 } })))
})
test('teacher records are projected to public summary only', () => {
  assert.deepEqual(summaries(ok({ records: [{taskId:1, title:'北门', status:'OPEN', pickupCode:'redacted'}] })),
    [{ taskId:1, title:'北门', phase:'OPEN' }])
})
test('v1 items support phase', () => {
  assert.equal(summaries(ok({ items: [{taskId:2, title:'东门', phase:'CHOOSING'}] }))[0].phase, 'CHOOSING')
})
test('missing data is distinct from empty list', () => {
  assert.deepEqual(summaries(ok({ records: [] })), [])
  assert.throws(() => summaries(ok({})))
})
test('deny malformed or failed responses', () => {
  assert.throws(() => decode(200, 'offline'))
  assert.throws(() => decode(403, '{"code":403,"traceId":"mock-403"}'), /mock-403/)
  assert.throws(() => decode(200, '{"code":401}'), /401/)
})

test('mine filters respect role and pending invitations',()=>{
  const [item]=summaries(ok({items:[{taskId:1,title:'北门',version:3,phase:'OPEN'}]}))
  assert.equal(item.version,3)
  assert.equal(matches(item,'邀请'),false)
  assert.ok(matches({...item,invited:true},'待处理'))
  assert.ok(matches({...item,role:'HELPER'},'我参与'))
  assert.ok(matches({...item,role:'PUBLISHER',phase:'CHOOSING'},'待处理'))
  assert.ok(matches({...item,phase:'CANCELLED'},'已结束'))
  assert.equal(taskLabel('CANCELLED'),'已取消')
})
test('failure hints expose only trace suffix',()=>{
  assert.throws(()=>decode(429,'{"code":429,"traceId":"private-12345678"}'),/^Error: HTTP 429 · 操作频繁，请稍后重试 · 12345678$/)
  assert.throws(()=>decode(503,'{"code":503}'),/保留输入/)
})
