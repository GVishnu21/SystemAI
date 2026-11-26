/**
 * System-audio capture.
 *
 * Electron's main process answers getDisplayMedia() with `audio: 'loopback'`, which is Chromium's
 * WASAPI loopback of the default render (playback) device. This module never requests a microphone stream,
 * so the microphone is never opened. (The main process also denies the 'media' permission.)
 */

const WORKLET = `
class Chunker extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1600); this.n = 0 }
  process(inputs) {
    const ch = inputs[0]
    if (!ch || ch.length === 0) return true
    const frames = ch[0].length
    for (let i = 0; i < frames; i++) {
      let s = 0
      for (let c = 0; c < ch.length; c++) s += ch[c][i]
      this.buf[this.n++] = s / ch.length
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.n = 0 }
    }
    return true
  }
}
registerProcessor('chunker', Chunker)
`

export interface CaptureHandle {
  stop(): void
  trackLabel: string
}

export function floatToPcm16(f: Float32Array): ArrayBuffer {
  const out = new Int16Array(f.length)
  for (let i = 0; i < f.length; i++) {
    const s = Math.max(-1, Math.min(1, f[i]))
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return out.buffer
}

export function rms(f: Float32Array): number {
  let s = 0
  for (let i = 0; i < f.length; i++) s += f[i] * f[i]
  return Math.sqrt(s / f.length)
}

/** Must be called from a user gesture handler AFTER window.api.armCapture(). */
export async function startLoopback(onFrame: (f: Float32Array) => void): Promise<CaptureHandle> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
  // Chromium requires a video track to be requested; we discard it immediately. Only audio is used.
  stream.getVideoTracks().forEach((t) => {
    t.stop()
    stream.removeTrack(t)
  })
  const audioTracks = stream.getAudioTracks()
  if (audioTracks.length === 0) throw new Error('No system audio track was provided by Windows (loopback unavailable).')

  const ctx = new AudioContext({ sampleRate: 16000 })
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
  await ctx.audioWorklet.addModule(url)
  URL.revokeObjectURL(url)
  const src = ctx.createMediaStreamSource(new MediaStream(audioTracks))
  const node = new AudioWorkletNode(ctx, 'chunker', { numberOfOutputs: 0 }) // not routed to speakers: no echo
  node.port.onmessage = (e: MessageEvent<Float32Array>) => onFrame(e.data)
  src.connect(node)

  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    try { node.disconnect() } catch {}
    audioTracks.forEach((t) => t.stop())
    void ctx.close()
  }
  audioTracks[0].addEventListener('ended', stop)
  return { stop, trackLabel: audioTracks[0].label }
}

/** Rough pitch estimate from zero crossings (for the self-test tone check). */
export function estimateFreq(all: Float32Array[], sampleRate = 16000): number {
  let crossings = 0, n = 0, prev = 0
  for (const f of all) for (let i = 0; i < f.length; i++) {
    if ((prev < 0 && f[i] >= 0)) crossings++
    prev = f[i]; n++
  }
  return n ? crossings / (n / sampleRate) : 0
}
