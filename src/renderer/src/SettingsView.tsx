import { useEffect, useState } from 'react'
import type { KeyStatus, Settings } from '../../shared/types'

const PRESETS = [
  { name: 'Ollama (local, free)', url: 'http://localhost:11434/v1', model: 'llama3.2' },
  { name: 'Groq (fast, free key)', url: 'https://api.groq.com/openai/v1', model: 'llama-3.1-8b-instant' },
  { name: 'OpenRouter (free models)', url: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free' }
]

export function SettingsView() {
  const [s, setS] = useState<Settings | null>(null)
  const [ks, setKs] = useState<KeyStatus | null>(null)
  const [dg, setDg] = useState('')
  const [an, setAn] = useState('')
  const [fk, setFk] = useState('')
  const [models, setModels] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const reload = async () => { setS(await window.api.getSettings()); setKs(await window.api.keyStatus()) }
  useEffect(() => { void reload() }, [])
  if (!s || !ks) return null

  const saveKey = async (w: 'deepgram' | 'anthropic' | 'free', v: string, clear: () => void) => {
    try { await window.api.setKey(w, v); clear(); setMsg('Key saved (encrypted with Windows DPAPI).'); await reload() }
    catch (e) { setMsg((e as Error).message) }
  }
  return (
    <div className="page">
      <h1>Settings</h1>
      <div className="card">
        <h3>API keys</h3>
        <p className="muted">Keys are encrypted with Windows DPAPI and stored on this PC. They are never shown again and never exposed to the UI.</p>
        {!ks.encryptionAvailable && <div className="alert">OS encryption is unavailable; keys cannot be stored.</div>}
        <label>Deepgram (speech-to-text) {ks.deepgram ? <span className="ok">● saved</span> : <span className="muted">not set</span>}</label>
        <div className="row">
          <input className="input" type="password" autoComplete="off" placeholder="Paste Deepgram API key" value={dg} onChange={(e) => setDg(e.target.value)} />
          <button className="btn primary" disabled={!dg.trim()} onClick={() => saveKey('deepgram', dg, () => setDg(''))}>Save</button>
          <button className="btn" disabled={!ks.deepgram} onClick={async () => { await window.api.clearKey('deepgram'); await reload() }}>Remove</button>
        </div>
        <label>Anthropic (Claude) {ks.anthropic ? <span className="ok">● saved</span> : <span className="muted">not set</span>}</label>
        <div className="row">
          <input className="input" type="password" autoComplete="off" placeholder="Paste Anthropic API key" value={an} onChange={(e) => setAn(e.target.value)} />
          <button className="btn primary" disabled={!an.trim()} onClick={() => saveKey('anthropic', an, () => setAn(''))}>Save</button>
          <button className="btn" disabled={!ks.anthropic} onClick={async () => { await window.api.clearKey('anthropic'); await reload() }}>Remove</button>
        </div>
        {msg && <p className="muted">{msg}</p>}
      </div>
      <div className="card">
        <h3>Free AI model (used by the Enter-to-ask box on Live capture)</h3>
        <p className="muted">Pick a preset. Ollama runs fully on your PC (free, private). Groq is very fast and needs a free key from console.groq.com. OpenRouter hosts free open models and needs a free account key.</p>
        <label>Preset</label>
        <select
          className="input"
          value={PRESETS.find((p) => p.url === s.freeBaseUrl)?.name ?? 'Custom'}
          onChange={(e) => {
            const p = PRESETS.find((x) => x.name === e.target.value)
            if (p) setS({ ...s, freeBaseUrl: p.url, freeModel: p.model })
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
          <option>Custom</option>
        </select>
        <label>Server URL (OpenAI-compatible)</label>
        <input className="input" value={s.freeBaseUrl} onChange={(e) => setS({ ...s, freeBaseUrl: e.target.value })} />
        <label>Model name</label>
        <div className="row">
          <input className="input" value={s.freeModel} onChange={(e) => setS({ ...s, freeModel: e.target.value })} />
          <button
            className="btn"
            onClick={async () => {
              try {
                const m = await window.api.freeModels(s.freeBaseUrl)
                setModels(m)
                setMsg(m.length ? `${m.length} models available — pick one from the dropdown below, then click Save settings.` : 'No models returned.')
              } catch (e) {
                setMsg((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
              }
            }}
          >
            Load models
          </button>
        </div>
        {models.length > 0 && (
          <select className="input" value={models.includes(s.freeModel) ? s.freeModel : ''} onChange={(e) => e.target.value && setS({ ...s, freeModel: e.target.value })}>
            <option value="">— choose from {models.length} available models —</option>
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        )}
        <label>API key (not needed for Ollama) {ks.free ? <span className="ok">● saved</span> : <span className="muted">not set</span>}</label>
        <div className="row">
          <input className="input" type="password" autoComplete="off" placeholder="Paste key (OpenRouter etc.)" value={fk} onChange={(e) => setFk(e.target.value)} />
          <button className="btn primary" disabled={!fk.trim()} onClick={() => saveKey('free', fk, () => setFk(''))}>Save</button>
          <button className="btn" disabled={!ks.free} onClick={async () => { await window.api.clearKey('free'); await reload() }}>Remove</button>
        </div>
        <div className="row"><button className="btn primary" onClick={async () => { await window.api.saveSettings(s); setMsg('Settings saved.') }}>Save settings</button></div>
      </div>
      <div className="card">
        <h3>Models</h3>
        <label>Claude model</label>
        <input className="input" value={s.claudeModel} onChange={(e) => setS({ ...s, claudeModel: e.target.value })} />
        <label>Deepgram model</label>
        <input className="input" value={s.sttModel} onChange={(e) => setS({ ...s, sttModel: e.target.value })} />
        <label>Language code (e.g. en, es, hi, multi)</label>
        <input className="input" value={s.language} onChange={(e) => setS({ ...s, language: e.target.value })} />
        <div className="row"><button className="btn primary" onClick={async () => { await window.api.saveSettings(s); setMsg('Settings saved.') }}>Save settings</button></div>
      </div>
    </div>
  )
}
