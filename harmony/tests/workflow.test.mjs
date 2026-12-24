import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === './Draft' ? './Draft.ts' : specifier, context)
  }
})
const { DemoFlow, actionFor, verify } = await import('../entry/src/main/ets/services/Workflow.ts')
hook.deregister()

test('T04 invitation, back, reselect and one order',()=>{
  const d=new DemoFlow()
  const run=(p,...args)=>d.run(p,actionFor(d.view(p),...args))
  run(true,'INVITE',2)
  const response=actionFor(d.view(false),'RESPOND',0,true)
  assert.equal(response.invitationId,7)
  assert.equal(d.run(false,response).orderId,null)
  assert.equal(run(true,'SELECT',2).orderId,null)
  const old=actionFor(d.view(true),'CONFIRM_ORDER',2)
  assert.equal(run(true,'BACK').candidates[0].helperId,2)
  run(true,'SELECT',2)
  assert.throws(()=>d.run(true,old))
  const final=actionFor(d.view(true),'CONFIRM_ORDER',2)
  const result=d.run(true,final)
  assert.ok(result.orderId)
  assert.throws(()=>d.run(true,final))
  assert.equal(verify(d.view(false),81).orderId,result.orderId)
})
test('decline and apply do not create orders',()=>{
  const d=new DemoFlow()
  d.run(true,actionFor(d.view(true),'INVITE',2))
  assert.equal(d.run(false,actionFor(d.view(false),'RESPOND',0,false)).phase,'OPEN')
  assert.equal(d.run(false,actionFor(d.view(false),'APPLY')).orderId,null)
  assert.throws(()=>actionFor(d.view(true),'SELECT',3))
})
test('T05 reject wrong role, mismatched helper, task and premature order',()=>{
  const d=new DemoFlow()
  d.run(false,actionFor(d.view(false),'APPLY'))
  const t=d.run(true,actionFor(d.view(true),'SELECT',2))
  assert.throws(()=>actionFor({...t,role:'VIEWER',candidates:[]},'CONFIRM_ORDER',2))
  assert.throws(()=>actionFor(t,'CONFIRM_ORDER',3))
  assert.throws(()=>verify(t,82))
  assert.throws(()=>verify({...t,orderId:9},81))
  assert.throws(()=>actionFor(t,'ACCEPT'))
})
