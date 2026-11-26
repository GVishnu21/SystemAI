import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WebSocketServer } from 'ws'
import { parseDeepgram, deepgramUrl } from '../src/main/stt-parse.ts'
import { SttClient, type SttInternalEvent } from '../src/main/stt.ts'

const result = (text: string, is_final: boolean, start = 1.5) =>
  JSON.stringify({ type: 'Results', is_final, start, channel: { alternatives: [{ transcript: text }] } })

test('parseDeepgram handles results, empties and junk', () => {
  assert.deepEqual(parseDeepgram(result('hello world', true, 2.25)), { text: 'hello world', isFinal: true, startSec: 2.25 })
  assert.equal(parseDeepgram(result('   ', true)), null)
  assert.equal(parseDeepgram('{"type":"Metadata"}'), null)
  assert.equal(parseDeepgram('not json'), null)
})

test('deepgramUrl requests 16k mono linear16 with interim results', () => {
  const u = new URL(deepgramUrl('nova-3', 'en'))
  assert.equal(u.searchParams.get('encoding'), 'linear16')
  assert.equal(u.searchParams.get('sample_rate'), '16000')
  assert.equal(u.searchParams.get('channels'), '1')
  assert.equal(u.searchParams.get('interim_results'), 'true')
})

test('SttClient streams audio to a (mock) provider and surfaces interim/final events', async () => {
  const wss = new WebSocketServer({ port: 0 })
  const port = (wss.address() as any).port
  const received: { bin: number; text: string[] } = { bin: 0, text: [] }
  let auth = ''
  wss.on('connection', (sock, req) => {
    auth = String(req.headers.authorization)
    sock.on('message', (data, isBinary) => {
      if (isBinary) {
        received.bin += (data as Buffer).length
        if (received.bin === 6400) {
          sock.send(result('hel', false))
          sock.send(result('hello there', true, 0.5))
        }
      } else received.text.push(data.toString())
    })
  })
  const events: SttInternalEvent[] = []
  const c = new SttClient({ apiKey: 'KEY123', model: 'nova-3', language: 'en', url: `ws://127.0.0.1:${port}`, onEvent: (e) => events.push(e) })
  c.start()
  c.send(Buffer.alloc(3200)) // queued before open
  await new Promise((r) => setTimeout(r, 200))
  c.send(Buffer.alloc(3200))
  await new Promise((r) => setTimeout(r, 300))
  c.stop()
  await new Promise((r) => setTimeout(r, 1800))
  wss.close()

  assert.equal(auth, 'Token KEY123')
  assert.equal(received.bin, 6400)
  assert.ok(received.text.some((t) => t.includes('CloseStream')))
  assert.deepEqual(events.filter((e) => e.type !== 'status'), [
    { type: 'interim', text: 'hel' },
    { type: 'final', text: 'hello there', startSec: 0.5 }
  ])
  assert.ok(events.some((e) => e.type === 'status' && e.state === 'open'))
  assert.ok(events.some((e) => e.type === 'status' && e.state === 'closed'))
})

test('SttClient reports auth rejection', async () => {
  const wss = new WebSocketServer({ port: 0, verifyClient: (_i, cb) => cb(false, 401, 'Unauthorized') })
  const port = (wss.address() as any).port
  const events: SttInternalEvent[] = []
  new SttClient({ apiKey: 'bad', model: 'm', language: 'en', url: `ws://127.0.0.1:${port}`, onEvent: (e) => events.push(e) }).start()
  await new Promise((r) => setTimeout(r, 400))
  wss.close()
  const err = events.find((e) => e.type === 'status' && e.state === 'error') as any
  assert.match(err.message, /401/)
})
