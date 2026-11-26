import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildContext, chunkTranscript, fmtTs, renderTranscript } from '../src/main/context.ts'
import type { SegmentRow } from '../src/shared/types.ts'

const mk = (n: number, len = 50): SegmentRow[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, session_id: 1, ts_ms: i * 5000, text: `line${i} ` + 'x'.repeat(len) }))

test('fmtTs', () => {
  assert.equal(fmtTs(0), '00:00')
  assert.equal(fmtTs(65_000), '01:05')
  assert.equal(fmtTs(3_725_000), '1:02:05')
})

test('short transcripts are passed whole with timestamps', () => {
  const s = mk(3)
  assert.equal(buildContext(s, []), renderTranscript(s))
  assert.match(buildContext(s, []), /^\[00:00\] line0/)
})

test('long transcripts: keeps opening, closing and hit neighbourhood within budget', () => {
  const s = mk(2000)
  const ctx = buildContext(s, [1000], 20_000)
  assert.ok(ctx.length <= 20_000 + 200)
  assert.ok(ctx.includes('line0 '))
  assert.ok(ctx.includes('line1999 '))
  assert.ok(ctx.includes('line999 ') && ctx.includes('line997 ') && ctx.includes('line1001 '))
  assert.ok(!ctx.includes('line500 '))
  assert.ok(ctx.includes('[... omitted ...]'))
})

test('chunkTranscript respects the size limit', () => {
  const chunks = chunkTranscript(mk(500), 5000)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every((c) => c.length <= 5000 + 100))
  assert.equal(chunks.join('').split('\n').filter(Boolean).length, 500)
})
