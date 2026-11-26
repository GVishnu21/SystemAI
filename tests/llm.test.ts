import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { parseSseLine, streamChat } from '../src/main/llm.ts'

test('parseSseLine', () => {
  assert.deepEqual(parseSseLine('data: {"choices":[{"delta":{"content":"Hi"}}]}'), { delta: 'Hi' })
  assert.deepEqual(parseSseLine('data: [DONE]'), { done: true })
  assert.equal(parseSseLine(': keep-alive'), null)
  assert.equal(parseSseLine('data: {"choices":[{"delta":{}}]}'), null)
  assert.equal(parseSseLine('data: not-json'), null)
  assert.throws(() => parseSseLine('data: {"error":{"message":"rate limited"}}'), /rate limited/)
})

function serve(handler: Parameters<typeof createServer>[1]) {
  return new Promise<{ url: string; close: () => void }>((resolve) => {
    const s = createServer(handler)
    s.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${(s.address() as any).port}/v1`, close: () => s.close() }))
  })
}

test('streamChat streams deltas from an OpenAI-compatible server and sends auth/body', async () => {
  let seen: any = null
  let auth = ''
  const srv = await serve((req, res) => {
    auth = String(req.headers.authorization)
    let b = ''
    req.on('data', (c) => (b += c))
    req.on('end', () => {
      seen = JSON.parse(b)
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      const part = (t: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`
      res.write(part('Hel'))
      setTimeout(() => {
        res.write(part('lo'))
        res.write('data: [DONE]\n\n')
        res.end()
      }, 30)
    })
  })
  const deltas: string[] = []
  const out = await streamChat({
    baseUrl: srv.url, model: 'm1', apiKey: 'k',
    messages: [{ role: 'user', content: 'q' }], onDelta: (d) => deltas.push(d)
  })
  srv.close()
  assert.equal(out, 'Hello')
  assert.deepEqual(deltas, ['Hel', 'lo'])
  assert.equal(auth, 'Bearer k')
  assert.equal(seen.stream, true)
  assert.equal(seen.model, 'm1')
})

test('streamChat gives friendly errors', async () => {
  const s404 = await serve((_q, r) => { r.writeHead(404); r.end('no such model') })
  await assert.rejects(streamChat({ baseUrl: s404.url, model: 'zzz', messages: [], onDelta() {} }), /not found/)
  s404.close()
  const s401 = await serve((_q, r) => { r.writeHead(401); r.end('x') })
  await assert.rejects(streamChat({ baseUrl: s401.url, model: 'm', messages: [], onDelta() {} }), /rejected the API key/)
  s401.close()
  await assert.rejects(streamChat({ baseUrl: 'http://127.0.0.1:1/v1', model: 'llama3.2', messages: [], onDelta() {} }), /Ollama/)
})
