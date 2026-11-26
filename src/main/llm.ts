/** Streaming chat client for any OpenAI-compatible endpoint (Ollama, OpenRouter, LM Studio, ...). */

export interface LlmOptions {
  baseUrl: string // e.g. http://localhost:11434/v1 or https://openrouter.ai/api/v1
  model: string
  apiKey?: string | null
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[]
  onDelta: (d: string) => void
  signal?: AbortSignal
}

/** Extract the text delta from one SSE line, or null. Returns '' marker 'DONE' via the done flag. */
export function parseSseLine(line: string): { delta?: string; done?: boolean } | null {
  const l = line.trim()
  if (!l.startsWith('data:')) return null
  const payload = l.slice(5).trim()
  if (payload === '[DONE]') return { done: true }
  try {
    const j = JSON.parse(payload)
    const delta: string | undefined = j?.choices?.[0]?.delta?.content ?? j?.choices?.[0]?.message?.content
    if (j?.error) throw new Error(j.error.message ?? 'Model error')
    return delta ? { delta } : null
  } catch (e) {
    if (e instanceof SyntaxError) return null
    throw e
  }
}

export async function streamChat(o: LlmOptions): Promise<string> {
  const url = o.baseUrl.replace(/\/+$/, '') + '/chat/completions'
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (o.apiKey) headers.Authorization = `Bearer ${o.apiKey}`
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model: o.model, messages: o.messages, stream: true }),
      signal: o.signal
    })
  } catch (e) {
    const host = new URL(url).host
    throw new Error(
      `Could not reach the model server at ${host}. ` +
        (host.startsWith('localhost') || host.startsWith('127.')
          ? 'Is Ollama installed and running? (Install from https://ollama.com, then run: ollama pull ' + o.model + ')'
          : 'Check your internet connection.')
    )
  }
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 300)
    if (res.status === 401 || res.status === 403) throw new Error('The model server rejected the API key (HTTP ' + res.status + ').')
    if (res.status === 404) throw new Error(`Model "${o.model}" was not found on the server. ${body}`)
    throw new Error(`Model server error (HTTP ${res.status}). ${body}`)
  }
  if (!res.body) throw new Error('The model server returned no stream.')
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let full = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i)
      buf = buf.slice(i + 1)
      const r = parseSseLine(line)
      if (r?.delta) {
        full += r.delta
        o.onDelta(r.delta)
      }
      if (r?.done) return full
    }
  }
  const tail = parseSseLine(buf)
  if (tail?.delta) {
    full += tail.delta
    o.onDelta(tail.delta)
  }
  return full
}

export const FREE_SYSTEM_PROMPT =
  'Act as a Computer Science professional with 5 years of industry experience attending a technical interview.\n' +
  "I'll provide interview questions that may contain missing words, grammatical errors, unclear speech, repetitions, or conversational inconsistencies.\n" +
  'Your job is to:\n' +
  "Understand the interviewer's intended technical question, even if words are missing or unclear.\n" +
  'Ignore grammatical mistakes, repetitions, and irrelevant inconsistencies.\n' +
  'Answer the intended question directly, accurately, and confidently.\n' +
  'Keep answers short, natural, and interview-ready (ideally 2–5 sentences).\n' +
  'Use simple professional English and practical, industry-level explanations.\n' +
  'Avoid unnecessary introductions, lengthy explanations, and textbook-style answers.\n' +
  'If minor ambiguity exists, assume the most likely meaning. Ask for clarification only when absolutely necessary.\n' +
  'For coding questions, provide a clean solution with a brief explanation.\n' +
  'Important: Respond as an experienced professional answering in a real interview. Do not explain your interpretation or correct the question. Output only the answer I should speak to the interviewer.'

/** Ask an OpenAI-compatible server which models this key can use. */
export async function listModels(baseUrl: string, apiKey?: string | null): Promise<string[]> {
  const url = baseUrl.replace(/\/+$/, '') + '/models'
  const headers: Record<string, string> = {}
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`
  let res: Response
  try {
    res = await fetch(url, { headers })
  } catch {
    throw new Error(`Could not reach ${new URL(url).host}.`)
  }
  if (res.status === 401 || res.status === 403) throw new Error('The server rejected the API key.')
  if (!res.ok) throw new Error(`Could not list models (HTTP ${res.status}).`)
  const j: any = await res.json()
  const ids: string[] = (j.data ?? j.models ?? []).map((m: any) => m.id ?? m.name).filter(Boolean)
  // keep chat models only (drop speech/TTS/guard models)
  return ids.filter((id) => !/whisper|orpheus|tts|guard|embed/i.test(id)).sort()
}
