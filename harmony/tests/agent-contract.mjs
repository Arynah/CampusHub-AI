import test from 'node:test'
import assert from 'node:assert/strict'
import policy from '../../backend/src/agent/policy.js'
import extractor from '../../backend/src/agent/extractor.js'
import { Editor, Fields, validate, command, localTime } from '../entry/src/main/ets/services/Draft.ts'

process.env.MODEL_MODE = 'rule'
async function next(old, input) {
  const version = old?.version ?? 0
  const body = policy.validate({ draftId: old?.snapshot.draftId, version, ...input }, 'ui02-' + version)
  const now = Date.now()
  const change = await extractor.extract(body, old, now)
  const result = policy.merge(old, change, now)
  const d = result.snapshot
  d.draftId = 9
  d.card.cardId = 'd9-v' + d.version
  validate(d, old?.snapshot)
  return { ...result, version: d.version }
}

function form() {
  const e = new Editor(new Fields())
  e.station = '北门驿站'
  e.location = '图书馆门口'
  e.count = '2'
  e.reward = '10'
  e.time = localTime(new Date(Date.now() + 86400000).toISOString())
  return e
}

test('rule clarification to publish preview and stale card', async () => {
  const first = await next(null, { text: '帮我跑腿' })
  assert.equal(first.snapshot.phase, 'DRAFT')
  const patch = form().diff(first.snapshot.fields)
  const ready = await next(first, { patch: { ...patch, subType: 'EXPRESS' } })
  assert.equal(ready.snapshot.phase, 'READY')
  const edited = await next(ready, { patch: { rewardFen: 1100 } })
  assert.throws(() => command(edited.snapshot, ready.snapshot, 'PUBLISH'), /旧卡/)
  assert.equal(command(edited.snapshot, edited.snapshot, 'PUBLISH').version, 3)
})

test('first turn accepts structured form without model', async () => {
  const patch = form().diff(new Fields())
  const ready = await next(null, { patch: { ...patch, subType: 'EXPRESS' } })
  assert.equal(ready.snapshot.fields.rewardFen, 1000)
  assert.equal(ready.snapshot.card.kind, 'PUBLISH_PREVIEW')
})

test('REL-02 conflicting edits require explicit confirmation even for unchanged values',async()=>{
  const ready=await next(null,{patch:{...form().diff(new Fields()),subType:'EXPRESS'}})
  const held=await next(ready,{text:'交接点先等等，改成三件'})
  const d=held.snapshot
  assert.equal(d.phase,'DRAFT')
  assert.equal(d.fields.packageCount,3)
  assert.deepEqual(d.conflicts,['location'])
  assert.throws(()=>command(d,d,'PUBLISH'))
  assert.throws(()=>validate({...ready.snapshot,conflicts:['location']}))
  const editor=new Editor(d.fields)
  assert.deepEqual(editor.diff(d.fields),{})
  const patch=editor.diff(d.fields,'location')
  assert.deepEqual(patch,{location:'图书馆门口'})
  const updated=await next(held,{patch})
  assert.equal(updated.snapshot.phase,'READY')
  assert.throws(()=>command(updated.snapshot,ready.snapshot,'PUBLISH'))
})
