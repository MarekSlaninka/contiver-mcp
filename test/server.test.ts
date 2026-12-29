import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { createServer } from '../src/server.ts'

const doc = {external_id:'demo-1',issue_date:'2027-01-10',due_date:'2027-01-24',
  buyer:{name:'Demo',street:'Test 1',city:'Modra',zip:'90001',country:'SK'},
  lines:[{name:'Service',quantity:1,unit:'hod',unit_price:100,vat_rate:23}]}
type Result = Awaited<ReturnType<Client['callTool']>>
type Content = { text: string, resource: { blob: string } }
const first = (r: Result) => (r.content as Content[])[0]!
const parse = (r: Result) => JSON.parse(first(r).text)
const client = () => new Client({name:'test',version:'1'})
async function setup(t: TestContext, mode='test', key='cz_test_mock', respond: ()=>Response=()=>Response.json({id:'abc'})) {
  const calls: { url: string, method?: string, body: string, redirect?: string, headers: Record<string, string> }[] = []
  let time=0
  const server=createServer(key,mode,async (url,options)=>{
    calls.push({url,...options} as typeof calls[number])
    return respond()
  },()=>time)
  const [a,b]=InMemoryTransport.createLinkedPair()
  const c=client()
  await server.connect(a)
  await c.connect(b)
  t.after(()=>c.close())
  const call=(name: string,args: Record<string, unknown>)=>c.callTool({name,arguments:args})
  return {call,calls,expire:()=>time+=300001,prepare:async()=>parse(await call('prepare_invoice',{invoice:doc})).token}
}
test('real stdio handshake, default read mode', async t=>{
  const c=client()
  await c.connect(new StdioClientTransport({command:process.execPath,args:['src/main.ts'],env:{CONTIVER_API_KEY:'cz_mock'}}))
  t.after(()=>c.close())
  assert.deepEqual((await c.listTools()).tools.map(x=>x.name).sort(),['download_invoice','get_invoice','list_invoices','prepare_invoice'])
  assert.equal(parse(await c.callTool({name:'prepare_invoice',arguments:{invoice:doc}})).mode,'read')
})
test('reject mismatched environment',()=>{
  for(const [key,mode] of [['cz_mock','test'],['cz_test_mock','live'],['','read'],['cz_mock','auto']] as const)
    assert.throws(()=>createServer(key,mode))
})
test('preview, exact POST, no replay',async t=>{
  const {call,calls,prepare}=await setup(t)
  const token=await prepare()
  assert.equal(calls.length,0)
  assert.equal(parse(await call('submit_invoice',{token})).id,'abc')
  assert.ok((await call('submit_invoice',{token})).isError)
  assert.equal(calls.length,1)
  assert.equal(calls[0]!.url,'https://app.contiver.sk/api/zona/v1/prijem')
  assert.equal(calls[0]!.method,'POST')
  assert.deepEqual(JSON.parse(calls[0]!.body),{...doc,currency:'EUR',doc_type:'invoice'})
})
test('expiry and process isolation',async t=>{
  const a=await setup(t),b=await setup(t,'test','cz_test_other')
  const token=await a.prepare()
  assert.ok((await b.call('submit_invoice',{token})).isError)
  a.expire()
  assert.ok((await a.call('submit_invoice',{token})).isError)
  assert.equal(a.calls.length+b.calls.length,0)
})
test('invalid input never reaches API',async t=>{
  const {call,calls}=await setup(t)
  for(const invoice of [{...doc,issue_date:'2027-02-29'},{...doc,buyer:{...doc.buyer,ico:'12345678'}},
    {...doc,lines:[{...doc.lines[0],vat_rate:0}]},{...doc,send_now:true}])
    assert.ok((await call('prepare_invoice',{invoice})).isError)
  assert.ok((await call('get_invoice',{id:'../secret'})).isError)
  assert.equal(calls.length,0)
})
test('connection specific keys, fixed origin, pagination',async t=>{
  for(const key of ['cz_first','cz_second']){
    const {call,calls}=await setup(t,'read',key)
    await call('list_invoices',{zmenene_od:'2027-01-01T00:00:00Z',kurzor:'a&b'})
    assert.ok(calls[0]!.url.endsWith('kurzor=a%26b'))
    assert.equal(calls[0]!.headers.Authorization,'Bearer '+key)
    assert.equal(calls[0]!.redirect,'error')
  }
})
test('redacted errors and failed issuance',async t=>{
  for(const respond of [()=>Response.json({title:'cz_test_mock'},{status:422}),()=>Response.json({ok:false}),()=>Response.json({sent_now:false}),()=>{throw Error('cz_test_mock')}]){
    const {call,prepare,calls}=await setup(t,'test','cz_test_mock',respond)
    const result=await call('submit_invoice',{token:await prepare()})
    assert.ok(result.isError)
    assert.ok(!JSON.stringify(result).includes('cz_test_mock'))
    assert.equal(calls.length,1)
  }
})
test('binary resources',async t=>{
  for(const [format,body] of [['pdf','%PDF-1.4'],['xml','<Invoice/>']] as const){
    const {call}=await setup(t,'read','cz_mock',()=>new Response(body))
    const result=await call('download_invoice',{id:'abc',format})
    assert.equal(Buffer.from(first(result).resource.blob,'base64').toString(),body)
  }
})
test('live mode sends explicit send_now only on submission and preserves duplicate response',async t=>{
  const {call,calls}=await setup(t,'live','cz_mock',()=>Response.json({duplicate:true,id:'abc'}))
  const {token}=parse(await call('prepare_invoice',{invoice:{...doc,doc_type:'advance'},send_now:true}))
  assert.equal(calls.length,0)
  assert.ok(parse(await call('submit_invoice',{token})).duplicate)
  assert.equal(JSON.parse(calls[0]!.body).send_now,true)
  assert.equal(JSON.parse(calls[0]!.body).doc_type,'advance')
})
