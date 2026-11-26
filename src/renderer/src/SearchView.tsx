import { useState } from 'react'
import type { SearchHit } from '../../shared/types'

export function SearchView({ onOpen }: { onOpen: (id: number) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const go = async () => setHits(await window.api.search(q))
  return (
    <div className="page">
      <h1>Search transcripts</h1>
      <div className="row">
        <input className="input" placeholder="Search all sessions…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
        <button className="btn primary" onClick={go}>Search</button>
      </div>
      {hits && hits.length === 0 && <p className="muted">No matches.</p>}
      <div className="results">
        {hits?.map((h) => (
          <button key={h.segment_id} className="hit" onClick={() => onOpen(h.session_id)}>
            <b>{h.session_title}</b>
            <div>{h.snippet.split(/(\[\[|\]\])/).reduce<React.ReactNode[]>((acc, p, i, arr) => {
              if (p === '[[' || p === ']]') return acc
              acc.push(arr[i - 1] === '[[' ? <mark key={i}>{p}</mark> : p)
              return acc
            }, [])}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
