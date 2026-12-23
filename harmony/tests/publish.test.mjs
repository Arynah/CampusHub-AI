import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { recover, command, publication, checkCard, Intent, validate, simulate } from '../entry/src/main/ets/services/Draft.ts'
const sample = name => JSON.parse(readFileSync(new URL('../../shared/contracts/v1/examples/'+name+'.json',import.meta.url))).data
const ready = sample('READY')
const draft = sample('DRAFT')
test('five allowed kinds across shared examples',()=>{
  for (const name of ['DRAFT','READY','OPEN','CHOOSING','PREVIEW','ACCEPTED','PENDING_CONFIRM','COMPLETED']) {
    const d=sample(name)
    checkCard(d.card,d.phase)
  }
})
test('malformed cards fail closed',()=>{
  for (const bad of [{kind:'WEB'},{schemaVersion:2},{actions:['CONFIRM_ORDER']},{editable:['pickupCode']},{cardId:''}]) {
    assert.throws(()=>validate({...ready,card:{...ready.card,...bad}}))
  }
})
test('T02 stale card rejected after editing reward',()=>{
  const edited=simulate(ready,{version:2,patch:{rewardFen:1200}})
  assert.throws(()=>command(edited,ready,'PUBLISH'))
  assert.deepEqual(command(edited,edited,'PUBLISH'),{action:'PUBLISH',version:3,cardId:'d17-v3'})
})
test('no publishing from clarify; discard allowed',()=>{
  assert.throws(()=>command(draft,draft,'PUBLISH'))
  assert.equal(command(draft,draft,'DISCARD').action,'DISCARD')
})
test('T03 lock repeated clicks and retry identical intent only',()=>{
  const i=new Intent()
  assert.equal(i.begin('publish','a'),'a')
  assert.throws(()=>i.begin('publish','b'))
  i.end(false)
  assert.throws(()=>i.begin('discard','c'))
  assert.equal(i.begin('publish','d'),'a')
  i.end(true)
  assert.equal(i.begin('publish','e'),'e')
})
test('refuse unsafe or incomplete public fields',()=>{
  for(const f of [{location:'取件码1234'},{location:'宿舍301'},{packageCount:null},{rewardFen:null},{deadline:null}]){
    assert.throws(()=>validate({...ready,fields:{...ready.fields,...f}}))
  }
})
test('published requires OPEN task without order',()=>{
  const task=sample('OPEN')
  assert.equal(publication(task).taskId,81)
  for(const bad of [{taskId:null},{phase:'ACCEPTED'},{orderId:5},{role:'VIEWER'}]){
    assert.throws(()=>publication({...task,...bad}))
  }
})

test('409 OPEN has its own task version and no draft id',()=>{
  const task={...sample('OPEN'),version:1,card:{...sample('OPEN').card,actions:[]}}
  const result=recover(task,{...ready,version:7})
  assert.equal(result.task,task)
  assert.equal(result.draft,undefined)
  for(const patch of [{title:''},{role:'VIEWER'},{orderId:5},{card:null},{fields:null}]){
    assert.throws(()=>recover({...task,...patch},ready))
  }
})
test('409 CANCELLED clears only the matching newer draft',()=>{
  const receipt={phase:'CANCELLED',draftId:ready.draftId,version:ready.version+1}
  const result=recover(receipt,ready)
  assert.equal(result.task,undefined)
  assert.equal(result.draft,undefined)
  assert.match(result.message,/已放弃/)
  for(const patch of [{version:ready.version},{version:1.5},{draftId:ready.draftId+1},{version:undefined}]){
    assert.throws(()=>recover({...receipt,...patch},ready))
  }
})
test('409 editable snapshots still require newer versions and valid cards',()=>{
  for(const old of [draft,ready]){
    const next={...old,version:old.version+1}
    assert.equal(recover(next,old).draft,next)
    assert.throws(()=>recover(old,old))
    assert.throws(()=>recover({...next,phase:'UNKNOWN'},old))
    assert.throws(()=>recover({...next,card:null},old))
    assert.throws(()=>recover(null,old))
  }
})
