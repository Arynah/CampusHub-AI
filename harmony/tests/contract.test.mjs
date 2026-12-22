import test from 'node:test'
import assert from 'node:assert/strict'
import { decode, sessionOf, summaries } from '../entry/src/main/ets/services/Contract.ts'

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
