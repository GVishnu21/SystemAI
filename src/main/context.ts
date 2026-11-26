import type { SegmentRow } from '../shared/types.ts'

export function fmtTs(ms: number): string {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`
}

export function renderTranscript(segs: SegmentRow[]): string {
  return segs.map((s) => `[${fmtTs(s.ts_ms)}] ${s.text}`).join('\n')
}

/** Split into chunks of at most maxChars, on line boundaries. */
export function chunkTranscript(segs: SegmentRow[], maxChars: number): string[] {
  const chunks: string[] = []
  let cur = ''
  for (const s of segs) {
    const line = `[${fmtTs(s.ts_ms)}] ${s.text}\n`
    if (cur.length + line.length > maxChars && cur) {
      chunks.push(cur)
      cur = ''
    }
    cur += line
  }
  if (cur) chunks.push(cur)
  return chunks
}

/**
 * Build the transcript context for a question. Short transcripts go in whole.
 * Long ones: opening + closing portion + segments matching the question (with neighbours).
 */
export function buildContext(segs: SegmentRow[], hitSegmentIds: number[], maxChars = 120_000): string {
  const full = renderTranscript(segs)
  if (full.length <= maxChars) return full
  const keep = new Set<number>()
  const idx = new Map(segs.map((s, i) => [s.id, i]))
  const add = (i: number) => {
    if (i >= 0 && i < segs.length) keep.add(i)
  }
  for (const id of hitSegmentIds) {
    const i = idx.get(id)
    if (i !== undefined) for (let d = -2; d <= 2; d++) add(i + d)
  }
  let used = 0
  for (let i = 0; i < segs.length && used < maxChars * 0.15; i++) {
    add(i)
    used += segs[i].text.length + 10
  }
  used = 0
  for (let i = segs.length - 1; i >= 0 && used < maxChars * 0.15; i--) {
    add(i)
    used += segs[i].text.length + 10
  }
  const order = [...keep].sort((a, b) => a - b)
  let out = ''
  let prev = -2
  let total = 0
  for (const i of order) {
    const line = `[${fmtTs(segs[i].ts_ms)}] ${segs[i].text}\n`
    if (total + line.length > maxChars) break
    if (i !== prev + 1 && out) out += '[... omitted ...]\n'
    out += line
    total += line.length
    prev = i
  }
  return out
}
