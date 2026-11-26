import { useEffect, useRef, useState } from 'react'
import type { MessageRow, SegmentRow, SessionRow } from '../../shared/types'
import { Transcript } from './App'
import { Markdown, fmtDate } from './util'

export function SessionView({ id, onChanged, onDeleted }: { id: number; onChanged: () => void; onDeleted: () => void }) {
  const [session, setSession] = useState<SessionRow | null>(null)
  const [segs, setSegs] = useState<SegmentRow[]>([])
  const [msgs, setMsgs] = useState<MessageRow[]>([])
  const [summary, setSummary] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [streaming, setStreaming] = useState<{ id: string; question: string; text: string } | null>(null)
  const streamRef = useRef<string | null>(null)
  const chatEnd = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<'transcript' | 'summary' | 'ask'>('transcript')

  const load = async () => {
    const [ss, g, m] = await Promise.all([window.api.listSessions(), window.api.getSegments(id), window.api.getMessages(id)])
    const s = ss.find((x) => x.id === id) ?? null
    setSession(s); setSegs(g); setMsgs(m); setSummary(s?.summary ?? null)
  }
  useEffect(() => { void load() }, [id])

  useEffect(
    () =>
      window.api.onAskChunk((sid, delta, done, error) => {
        if (sid !== streamRef.current) return
        if (error) setErr(error)
        if (done) { streamRef.current = null; setStreaming(null); void load() }
        else setStreaming((s) => (s ? { ...s, text: s.text + delta } : s))
      }),
    [id]
  )
  useEffect(() => { if (chatEnd.current?.parentElement) chatEnd.current.parentElement.scrollTop = chatEnd.current.parentElement.scrollHeight }, [msgs.length, streaming?.text])

  const summarize = async () => {
    setBusy(true); setErr('')
    try { setSummary(await window.api.summarize(id)); onChanged() }
    catch (e) { setErr((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')) }
    finally { setBusy(false) }
  }

  const ask = async () => {
    const question = q.trim()
    if (!question || streaming) return
    setQ(''); setErr('')
    const sid = crypto.randomUUID()
    streamRef.current = sid
    setStreaming({ id: sid, question, text: '' })
    await window.api.ask(id, question, sid)
  }

  if (!session) return null
  return (
    <div className="sv">
      <div className="sv-head">
        <div><h2>{session.title}</h2><small className="muted">{fmtDate(session.started_at)} · {segs.length} lines</small></div>
        <div className="row">
          <button className="btn" onClick={() => window.api.exportSession(id)}>Export .md</button>
          <button className="btn danger-o" onClick={async () => { if (confirm('Delete this session and its transcript permanently?')) { await window.api.deleteSession(id); onDeleted() } }}>Delete</button>
        </div>
      </div>
      <div className="tabs">
        {(['transcript', 'summary', 'ask'] as const).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'ask' ? 'Ask Claude' : t[0].toUpperCase() + t.slice(1)}</button>
        ))}
      </div>
      {err && <div className="alert">{err}</div>}

      {tab === 'transcript' && <div className="card grow scroll"><Transcript segs={segs} />{segs.length === 0 && <p className="muted">No transcript lines were captured.</p>}</div>}

      {tab === 'summary' && (
        <div className="card grow scroll">
          <div className="row between">
            <h3>Summary</h3>
            <button className="btn primary" disabled={busy || segs.length === 0} onClick={summarize}>{busy ? 'Summarizing…' : summary ? 'Regenerate' : 'Generate summary'}</button>
          </div>
          {summary ? <Markdown text={summary} /> : <p className="muted">No summary yet.</p>}
        </div>
      )}

      {tab === 'ask' && (
        <div className="card grow chat">
          <div className="msgs">
            {msgs.length === 0 && !streaming && <p className="muted">Ask anything about this recording, e.g. “What were the main action items?” or “Explain the part about …”.</p>}
            {msgs.map((m) => (<div key={m.id} className={'bubble ' + m.role}>{m.role === 'user' ? m.content : <Markdown text={m.content} />}</div>))}
            {streaming && (<>
              <div className="bubble user">{streaming.question}</div>
              <div className="bubble assistant">{streaming.text ? <Markdown text={streaming.text} /> : <span className="muted">Thinking…</span>}<span className="caret" /></div>
            </>)}
            <div ref={chatEnd} />
          </div>
          <div className="row">
            <input className="input" placeholder="Ask about this session…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask()} />
            <button className="btn primary" disabled={!!streaming || !q.trim()} onClick={ask}>Ask</button>
          </div>
        </div>
      )}
    </div>
  )
}
