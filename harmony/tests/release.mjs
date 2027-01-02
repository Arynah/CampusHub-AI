import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { restoreDraft, Editor, validate, publication, command } from '../entry/src/main/ets/services/Draft.ts'
import { decode, sessionOf } from '../entry/src/main/ets/services/Contract.ts'
import { messages } from '../entry/src/main/ets/services/Events.ts'

assert.equal(process.env.CAMPUS_REL_TEST,'1','仅允许专用测试库')
process.env.NODE_ENV='test'
process.env.MODEL_MODE='rule'
const require=createRequire(new URL('../../backend/package.json',import.meta.url))
const db=require('./src/config/db')
const { start }=require('./src/index')
const creds=require('dotenv').parse(readFileSync(new URL('../../backend/.env.smoke',import.meta.url)))
const hook=registerHooks({resolve(name,context,next){return next(name==='./Draft'?'./Draft.ts':name,context)}})
const {verify,actionFor,reviewFor,pendingResult,handoffRole}=await import('../entry/src/main/ets/services/Workflow.ts')
hook.deregister()
let server
async function call(path,user,body,status=200,key=randomUUID()){
  const headers={'Content-Type':'application/json','Idempotency-Key':key}
  if(user) headers.Authorization='Bearer '+user.token
  const response=await fetch('http://127.0.0.1:3100/api'+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
  const text=await response.text()
  assert.equal(response.status,status,path)
  if(status>=400) return
  const result=decode(status,text)
  if(path==='/auth/login') return sessionOf(result)
  if(path.endsWith('/actions') && result.data?.phase==='OPEN') console.log('publish trace',result.traceId)
  return result.data
}
const login=(id,password)=>call('/auth/login',null,{studentId:id,password})
async function run(p,h,phrase,cancel=false){
  const turn=(body)=>call('/v1/drafts/turn',p,body)
  const first=validate(await turn({version:0,text:phrase}))
  const patch={subType:'EXPRESS',expressStation:'西门驿站',location:'体育馆门口',packageCount:2,rewardFen:850,deadline:new Date(Date.now()+86400000).toISOString()}
  const ready=validate(await turn({draftId:first.draftId,version:first.version,patch}),first)
  assert.equal(restoreDraft(await call('/v1/drafts/'+first.draftId,p),first.draftId).version,ready.version)
  const stale=command(ready,ready,'PUBLISH')
  const conflict=validate(await turn({draftId:first.draftId,version:ready.version,text:'交接点先等等，改成三件'}),ready)
  assert.equal(conflict.phase,'DRAFT')
  assert.ok(conflict.conflicts.includes('location'))
  assert.equal(conflict.fields.packageCount,3)
  const path='/v1/drafts/'+first.draftId+'/actions'
  await call(path,p,stale,409)
  const confirmed=validate(await turn({draftId:first.draftId,version:conflict.version,patch:new Editor(conflict.fields).diff(conflict.fields,'location')}),conflict)
  const body=command(confirmed,confirmed,'PUBLISH')
  const key=randomUUID()
  const t=publication(await call(path,p,body,200,key))
  assert.equal((await call(path,p,body,200,key)).taskId,t.taskId)
  const url='/v1/tasks/'+t.taskId
  const get=async u=>verify(await call(url,u),t.taskId)
  const act=async(u,op,id)=>verify(await call(url+'/actions',u,actionFor(await get(u),op,id)),t.taskId)
  if(cancel){
    await act(p,'INVITE',h.userId)
    assert.ok((await call('/v1/tasks?scope=mine',h)).items.some(row=>row.taskId===t.taskId))
    const invite=await get(h)
    await call(url+'/actions',h,actionFor(invite,'RESPOND',0,false))
    assert.equal((await get(h)).invitationId,null)
    assert.equal((await act(p,'CANCEL')).phase,'CANCELLED')
    assert.ok(!(await call('/v1/tasks?scope=public',h)).items.some(row=>row.taskId===t.taskId))
    return
  }
  await act(h,'APPLY')
  assert.equal((await act(p,'SELECT',h.userId)).orderId,null)
  const order=await act(p,'CONFIRM_ORDER',h.userId)
  const handoff=url+'/handoff'
  const x=await login('990000003',creds.X)
  assert.equal(handoffRole(order,p.userId),'share')
  assert.equal(handoffRole(await get(h),h.userId),'read')
  await call(handoff,h,undefined,404)
  await call(handoff,h,{pickupCode:randomUUID()},403)
  for(const pickupCode of [randomUUID(),randomUUID()]){
    const shareKey=randomUUID()
    for(let i=0;i<2;i++)assert.ok((await call(handoff,p,{pickupCode},200,shareKey)).shared)
    assert.ok((await call(handoff,h)).pickupCode===pickupCode)
    await call(handoff,x,undefined,403)
    await call(handoff,p,undefined,403)
    assert.ok(!JSON.stringify(await get(h)).includes(pickupCode))
  }
  const msg=await call(url+'/messages',h,{text:'已在体育馆门口等候'})
  assert.deepEqual(messages(t.taskId,(await call(url+'/messages',p)).items).map(m=>m.id),[msg.id])
  assert.equal((await act(h,'FINISH')).phase,'PENDING_CONFIRM')
  await call(handoff,h,undefined,403)
  assert.equal((await act(p,'CONFIRM_DONE')).phase,'COMPLETED')
  await call(handoff,h,undefined,403)
  const state=async (u,relogin=false)=>{
    const fresh=!relogin?u:u.userId===1?await login('990000001',creds.P):await login('990000002',creds.H)
    for(let page=1;;page++){
      const list=await call('/orders/pending-review?page='+page+'&size=50',fresh)
      const result=pendingResult(list,order.orderId,page)
      if(result!=='more')return result
    }
  }
  for(const u of [p,h]){
    assert.equal(await state(u),'pending')
    const review=reviewFor(await get(u),u.userId,[4,4,4,4],'按时完成')
    await call('/reviews',u,review,201)
    assert.equal(await state(u,true),'reviewed')
    await call('/reviews',u,review,409)
  }
  console.log('P/H/task/order',p.userId,h.userId,t.taskId,order.orderId)
}
try{
  server=await start()
  const counts=async()=> (await db.query('SELECT DATABASE() AS name,(SELECT COUNT(*) FROM task) AS tasks,(SELECT COUNT(*) FROM order_table) AS orders,(SELECT COUNT(*) FROM review) AS reviews'))[0]
  const before=await counts()
  assert.equal(before.name,'campushub_ai_v3_test')
  const p=await login('990000001',creds.P),h=await login('990000002',creds.H)
  await run(p,h,'排练走不开，可以顺路去西门驿站帮忙拿两件快递吗')
  await run(h,p,'能把快递送来体育馆门口吗，西门驿站有两件')
  await run(p,h,'排练走不开，可以顺路去西门驿站帮忙拿两件快递吗',true)
  const after=await counts()
  console.log(before,after)
  assert.deepEqual([after.tasks-before.tasks,after.orders-before.orders,after.reviews-before.reviews],[3,2,4])
}finally{
  if(server) await new Promise(resolve=>server.close(resolve))
  await db.close()
}
