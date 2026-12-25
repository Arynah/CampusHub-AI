import test from 'node:test'
import assert from 'node:assert/strict'
import { Parser, newer, messages, delay } from '../entry/src/main/ets/services/Events.ts'

const frame=': ping\r\n\r\nid: 42\r\nevent: task.changed\r\ndata: {"taskId":81,\r\ndata: "label":"中文","version":4}\r\n\r\n'
const chat='id: 43\nevent: message.created\ndata: {"taskId":81,"messageId":9}\n\n'
test('T06 UTF8 byte splits, CRLF, comments, multiline, combined and truncated frames',()=>{
  const decoder=new TextDecoder()
  const parser=new Parser()
  const result=[]
  for(const byte of new TextEncoder().encode(frame)){
    result.push(...parser.feed(decoder.decode(Uint8Array.of(byte),{stream:true})))
  }
  assert.deepEqual(result,[{id:'42',kind:'task.changed',taskId:81}])
  assert.deepEqual(parser.feed(chat+frame+chat.slice(0,-1)).map(x=>x.id),['43','42'])
  assert.equal(parser.feed('\n')[0].id,'43')
})
test('T06 reset and malformed event rejection',()=>{
  const parser=new Parser()
  assert.equal(parser.feed('id: 9\nevent: sync.reset\ndata: {}\n\n')[0].kind,'sync.reset')
  assert.equal(parser.feed(chat.replace('43','-1')+chat.replace('message.created','other')).length,0)
  assert.throws(()=>parser.feed(chat.replace('81','null')))
})
test('decimal cursors ignore duplicate and old events including beyond safe integers',()=>{
  assert.ok(newer('10','9'))
  assert.ok(newer('9007199254740993','9007199254740992'))
  assert.ok(!newer('99','100'))
  assert.ok(!newer('100','100'))
})
test('message ids are scoped to a task and sorted',()=>{
  const m={id:2,senderId:1,text:'已到',createdAt:'12:00'}
  assert.deepEqual(messages(81,[m,m,{...m,id:1}]).map(v=>v.id),[1,2])
  assert.throws(()=>messages(82,[{...m,taskId:81}]))
  assert.deepEqual(messages(82,[]),[])
})
test('reconnect uses capped exponential delay',()=>{
  for(let i=0;i<5;i++) assert.ok(delay(i)>=1000*2**i && delay(i)<1000*2**i+300)
  assert.equal(delay(20),30000)
})
