import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

const field = z.string().trim().min(1).max(500)
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
const invoice = z.strictObject({
  external_id: field.describe('Stable unique identifier. Reuse unchanged after timeout.'),
  doc_type: z.enum(['invoice', 'advance']).default('invoice'),
  issue_date: z.iso.date(), due_date: z.iso.date(), delivery_date: z.iso.date().optional(),
  number: field.optional(), variable_symbol: z.string().regex(/^\d{1,10}$/).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).default('EUR'),
  buyer: z.strictObject({
    name: field, street: field, city: field, zip: field, country: z.string().regex(/^[A-Z]{2}$/),
    ico: field.optional(), dic: field.optional(), email: z.email().optional()
  }),
  lines: z.array(z.strictObject({
    name: field, quantity: z.number().positive(), unit: field,
    unit_price: z.number().nonnegative(), vat_rate: z.number().refine(n => [0,5,19,23].includes(n)),
    vat_category: z.enum(['E','AE','K','G','Z','O']).optional()
  })).min(1).max(100),
  order_ref: field.optional(), contract_ref: field.optional()
})
const text = (value, isError = false) => ({
  content: [{ type: 'text', text: JSON.stringify(value) }], isError
})
const fail = error => text({error}, true)
const base = 'https://app.contiver.sk/api/zona/v1'

export function createServer(key, mode = 'read', request = fetch, now = Date.now) {
  if (!/^cz_\S+$/.test(key ?? '') || !['read','test','live'].includes(mode) ||
      (mode !== 'read' && key.startsWith('cz_test_') !== (mode === 'test'))) {
    throw new Error('Invalid configuration')
  }
  const server = new McpServer({ name:'contiver-mcp', version:'0.1.0' })
  const pending = new Map()
  const register = (name, description, inputSchema, fn, write=false, local=false) =>
    server.registerTool(name, { description, inputSchema,
      annotations:{readOnlyHint:!write, destructiveHint:write, openWorldHint:!local}
    }, fn)

  async function api(path, body, format) {
    try {
      const response = await request(base + path, {
        method: body ? 'POST' : 'GET', redirect:'error', signal:AbortSignal.timeout(20000),
        headers:{Authorization:'Bearer '+key, ...(body && {'Content-Type':'application/json'})},
        body: body && JSON.stringify(body)
      })
      const data = await response.bytes()
      if (data.length > 5*1024*1024) return fail('Response exceeds 5 MiB. Check the client zone.')
      if (format && response.ok) {
        const mimeType = format === 'pdf' ? 'application/pdf' : 'application/xml'
        const head = Buffer.from(data.subarray(0,200)).toString().trimStart()
        if (format === 'pdf' ? !head.startsWith('%PDF-') : !/^<(\?xml|[\w-]+:|Invoice|CreditNote)/.test(head))
          return fail('Unexpected file type')
        return {content:[{type:'resource',resource:{uri:base+path,mimeType,blob:Buffer.from(data).toString('base64')}}]}
      }
      const result = JSON.parse(Buffer.from(data).toString().replaceAll(key,'[redacted]'))
      if (!response.ok) return text({http:response.status, errors:result.errors, title:result.title,
        retry_after:response.headers.get('retry-after')}, true)
      return text(result, result.ok === false || result.sent_now === false)
    } catch {
      return fail(body ? 'Outcome unknown. Check Contiver before retrying with the same external_id and data.'
        : 'Contiver unavailable or invalid response.')
    }
  }

  register('list_invoices','One page of changed issued documents for this connection. Use ISO timestamp and returned cursor.',
    {zmenene_od:z.iso.datetime({offset:true}), kurzor:field.optional()},
    async args => api('/faktury?'+new URLSearchParams(args)))
  register('get_invoice','Status and delivery information by Contiver ID.',{id},
    async args => api('/faktury/'+args.id))
  register('download_invoice','Return issued PDF or XML as an embedded resource to the MCP client.',
    {id,format:z.enum(['pdf','xml'])}, async args => api('/faktury/'+args.id+'/'+args.format, undefined, args.format))
  register('prepare_invoice','Local validation and exact preview only. Show all fields to the user. No API call.',
    {invoice, send_now:z.boolean().default(false)}, async ({invoice:doc,send_now}) => {
      const b = doc.buyer
      if (b.country==='SK' && b.ico && !/^\d{10}$/.test(b.dic ?? '')) return fail('SK company requires 10-digit DIČ')
      if (doc.lines.some(l => (l.vat_rate===0) !== Boolean(l.vat_category))) return fail('Set vat_category only for zero VAT')
      const body = send_now ? {...doc,send_now:true} : doc
      const token = mode==='read' ? undefined : randomUUID()
      if (token) {
        if (pending.size >= 32) pending.delete(pending.keys().next().value)
        pending.set(token,{body,expires:now()+300000})
      }
      return text({mode,body,token,warning:'Submission may issue and deliver even without send_now. Check connection settings.'})
    },false,true)
  if (mode !== 'read') register('submit_invoice',
    'POST the exact prepared invoice once within 5 minutes. May issue and deliver immediately. Require explicit human approval of preview in client before calling. Never retry with a new external_id.',
    {token:z.uuid()}, async ({token}) => {
      const entry = pending.get(token)
      pending.delete(token)
      if (!entry || entry.expires<=now()) return fail('Missing, used or expired preview')
      return api('/prijem',entry.body)
    },true)
  return server
}
