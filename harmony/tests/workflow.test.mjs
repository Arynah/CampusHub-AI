import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === './Draft' ? './Draft.ts' : specifier, context)
  }
})
const { DemoFlow, handoffRole, pendingResult, actionFor, verify, canReview, reviewFor, targetId } = await import('../entry/src/main/ets/services/Workflow.ts')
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

function accepted(){
  const d=new DemoFlow()
  d.run(false,actionFor(d.view(false),'APPLY'))
  d.run(true,actionFor(d.view(true),'SELECT',2))
  d.run(true,actionFor(d.view(true),'CONFIRM_ORDER',2))
  return d
}

test('T08 role gates and exactly two fulfillment steps',()=>{
  const d=accepted()
  assert.throws(()=>actionFor(d.view(true),'FINISH'))
  assert.throws(()=>actionFor(d.view(false),'CONFIRM_DONE'))
  assert.equal(canReview(d.view(true),1),false)
  const h=d.view(false)
  const finish=actionFor(h,'FINISH')
  assert.deepEqual(finish,{action:'FINISH',version:h.version,cardId:h.card.cardId})
  assert.equal(d.run(false,finish).phase,'PENDING_CONFIRM')
  assert.throws(()=>d.run(false,finish))
  assert.throws(()=>actionFor(d.view(false),'CONFIRM_DONE'))
  assert.throws(()=>reviewFor(d.view(true),1,[4,4,4,4],''))
  const done=actionFor(d.view(true),'CONFIRM_DONE')
  assert.equal(d.run(true,done).phase,'COMPLETED')
  assert.throws(()=>d.run(true,done))
  assert.equal(d.view(false).orderId,h.orderId)
  assert.deepEqual(d.view(false).card.actions,[])
})

test('T08 reviews require participation, scores and safe content',()=>{
  const d=accepted()
  d.run(false,actionFor(d.view(false),'FINISH'))
  d.run(true,actionFor(d.view(true),'CONFIRM_DONE'))
  const h=d.view(false)
  assert.equal(canReview(h,3),false)
  assert.equal(canReview({...h,role:'VIEWER'},2),false)
  assert.equal(canReview(d.view(true),1),true)
  assert.deepEqual(reviewFor(h,2,[5,4,3,2],' 好 '),{orderId:901,star:5,punctualScore:4,communicationScore:3,completionScore:2,content:'好'})
  for(const scores of [[0,1,2,3],[6,5,5,5],[1.5,3,4,5],[1,2]]) assert.throws(()=>reviewFor(h,2,scores,''))
  for(const text of ['取件码1234','a'.repeat(501)]) assert.throws(()=>reviewFor(h,2,[4,4,4,4],text))
})

test('Want only accepts positive safe task ids',()=>{
  assert.equal(targetId('81'),81)
  for(const id of ['0','-1','1.2','81?token=x','1e3','9007199254740992']) assert.equal(targetId(id),0)
})

test('handoff is limited to active parties',()=>{
  const d=accepted()
  assert.equal(handoffRole(d.view(true),1),'share')
  assert.equal(handoffRole(d.view(false),2),'read')
  assert.equal(handoffRole(d.view(false),3),'')
  assert.equal(handoffRole({...d.view(false),role:'VIEWER'},2),'')
  d.run(false,actionFor(d.view(false),'FINISH'))
  assert.equal(handoffRole(d.view(false),2),'')
  d.run(true,actionFor(d.view(true),'CONFIRM_DONE'))
  assert.equal(handoffRole(d.view(true),1),'')
})
test('pending review lookup requires complete pages before marking reviewed',()=>{
  const first={records:[{orderId:1}],page:1,size:1,total:2}
  const last={...first,page:2,records:[{orderId:2}]}
  assert.equal(pendingResult(first,2,1),'more')
  assert.equal(pendingResult(last,2,2),'pending')
  assert.equal(pendingResult(last,3,2),'reviewed')
  assert.equal(pendingResult({...first,total:0,records:[]},1,1),'reviewed')
  assert.throws(()=>pendingResult({...first,records:[]},1,1))
  assert.throws(()=>pendingResult(first,2,2))
})

test('only publisher may cancel advertised pre-order tasks',()=>{
  for(const apply of [false,true]){
    const d=new DemoFlow()
    if(apply)d.run(false,actionFor(d.view(false),'APPLY'))
    const current=d.view(true)
    assert.throws(()=>actionFor({...current,role:'HELPER'},'CANCEL'))
    assert.throws(()=>actionFor({...current,card:{...current.card,actions:[]}},'CANCEL'))
    const command=actionFor(current,'CANCEL')
    const result=verify(d.run(true,command),81)
    assert.equal(result.phase,'CANCELLED')
    assert.throws(()=>d.run(true,command))
    assert.throws(()=>actionFor(result,'CANCEL'))
  }
})
