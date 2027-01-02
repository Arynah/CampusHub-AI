import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {restoreDraft, modeLabel, fieldChanges, Editor, simulate, validate, safeInput, fen, deadline, localTime} from '../entry/src/main/ets/services/Draft.ts'
import {decode} from '../entry/src/main/ets/services/Contract.ts'
const sample=name=>JSON.parse(readFileSync(new URL('../../shared/contracts/v1/examples/'+name+'.json',import.meta.url)))
const first=sample('DRAFT').data
const ready=sample('READY').data

test('shared snapshots and conflict',()=>{
  validate(first)
  validate(ready,first)
  assert.throws(()=>decode(409,JSON.stringify(sample('409'))),/409/)
  assert.throws(()=>validate(first,ready))
  assert.throws(()=>validate({...ready,draftId:19},first))
})
test('T01 change count without changing station or privacy',()=>{
  const d=simulate(undefined,{version:0,text:'九点下课，北门三个快递，不公开宿舍号'})
  assert.deepEqual(d.fields.packageCount,3)
  const next=simulate(d,{version:1,text:'改成两个'})
  assert.equal(next.fields.packageCount,2)
  assert.equal(next.fields.expressStation,'北门')
  assert.equal(next.fields.hideDorm,true)
  assert.equal(next.fields.deadline,null)
  assert.equal(d.fields.packageCount,3)
})
test('partial form patch and clearing reward',()=>{
  const editor=new Editor(first.fields)
  editor.count='2'
  editor.reward='10'
  assert.deepEqual(editor.diff(first.fields),{packageCount:2,rewardFen:1000})
  const copy=new Editor(ready.fields)
  assert.deepEqual(copy.diff(ready.fields),{})
  copy.reward=''
  const patch=copy.diff(ready.fields)
  assert.deepEqual(patch,{rewardFen:null})
  assert.equal(simulate(ready,{version:2,patch}).phase,'DRAFT')
})
test('Shanghai time and currency',()=>{
  assert.equal(localTime('2030-05-01T04:00:00Z'),'2030-05-01 12:00')
  assert.throws(()=>deadline('2020-01-01 12:00'))
  assert.throws(()=>deadline('2030-02-31 12:00'))
  assert.equal(fen('0.29'),29)
  assert.throws(()=>fen('1.239'))
})
test('sensitive text and unknown card',()=>{
  for(const text of ['取件码1234','手机号13900000000','宿舍301']) assert.throws(()=>safeInput(text))
  assert.throws(()=>validate({...first,card:{...first.card,kind:'SCRIPT'}}))
})
test('text to form to text keeps the same draft',()=>{
  const editor=new Editor(first.fields)
  editor.reward='0.29'
  editor.location='图书馆门口'
  editor.time=localTime(new Date(Date.now()+86400000).toISOString())
  const filled=validate(simulate(first,{version:1,patch:editor.diff(first.fields)}),first)
  const next=validate(simulate(filled,{version:2,text:'改为两件'}),filled)
  assert.equal(next.phase,'READY')
  assert.equal(next.fields.rewardFen,29)
  assert.equal(next.fields.packageCount,2)
  assert.equal(next.fields.location,'图书馆门口')
  assert.equal(next.draftId,first.draftId)
})

test('reject values beyond server limits', () => {
  const editor = new Editor(first.fields)
  editor.count = '1000'
  assert.throws(() => editor.diff(first.fields))
  assert.throws(() => fen('0.00'))
  assert.throws(() => deadline(localTime(new Date(Date.now() + 367 * 86400000).toISOString())))
})

test('restore only matching active drafts and identify edits',()=>{
  assert.equal(restoreDraft(first,first.draftId).version,first.version)
  assert.throws(()=>restoreDraft(first,first.draftId+1))
  assert.equal(restoreDraft({phase:'CANCELLED',draftId:first.draftId,version:3},first.draftId),undefined)
  assert.match(fieldChanges(ready,ready,{rewardFen:ready.fields.rewardFen}),/手填.*报酬/)
  assert.match(modeLabel({...first,mode:'cloud',fallbackReason:null}),/云端/)
  assert.match(modeLabel({...first,mode:'cloud',fallbackReason:'NO_KEY'}),/降级/)
})
