export interface ParsedResult {
  text: string
  isFinal: boolean
  startSec: number
}

/** Parse one Deepgram live-streaming JSON message. Returns null for non-transcript messages. */
export function parseDeepgram(raw: string): ParsedResult | null {
  let m: any
  try {
    m = JSON.parse(raw)
  } catch {
    return null
  }
  if (m?.type !== 'Results') return null
  const text: string = m.channel?.alternatives?.[0]?.transcript ?? ''
  if (!text.trim()) return null
  return { text: text.trim(), isFinal: !!m.is_final, startSec: Number(m.start ?? 0) }
}

export function deepgramUrl(model: string, language: string): string {
  const p = new URLSearchParams({
    model,
    language,
    encoding: 'linear16',
    sample_rate: '16000',
    channels: '1',
    interim_results: 'true',
    smart_format: 'true',
    punctuate: 'true',
    endpointing: '400'
  })
  return `wss://api.deepgram.com/v1/listen?${p}`
}
