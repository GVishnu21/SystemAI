import { startLoopback, rms, estimateFreq } from './capture'

/** Headless check used by `npm run test:capture`. Started only with the --capture-selftest CLI flag. */
export async function runSelfTest(seconds: number): Promise<void> {
  const r: Record<string, unknown> = { ok: false, seconds }
  try {
    // 1. Microphone must be impossible: getUserMedia({audio}) has to be rejected.
    try {
      const m = await navigator.mediaDevices.getUserMedia({ audio: true })
      m.getTracks().forEach((t) => t.stop())
      r.micBlocked = false
    } catch (e) {
      r.micBlocked = true
      r.micError = (e as Error).name
    }

    // 2. Loopback capture.
    const frames: Float32Array[] = []
    const levels: number[] = []
    const t0 = performance.now()
    const h = await startLoopback((f) => {
      frames.push(f)
      levels.push(rms(f))
    })
    r.trackLabel = h.trackLabel
    await new Promise((res) => setTimeout(res, seconds * 1000))
    h.stop()
    r.durationMs = Math.round(performance.now() - t0)
    r.frames = frames.length
    r.samples = frames.length * 1600
    const loud = levels.filter((l) => l > 0.005)
    r.rmsPeak = Number(Math.max(0, ...levels).toFixed(4))
    r.rmsAvg = Number((levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length)).toFixed(4))
    r.nonSilentFrac = Number((loud.length / Math.max(1, levels.length)).toFixed(3))
    r.estFreqHz = Math.round(estimateFreq(frames.filter((f) => rms(f) > 0.005)))
    r.ok = frames.length > 0
  } catch (e) {
    r.error = `${(e as Error).name}: ${(e as Error).message}`
  }
  window.api.reportSelfTest(r)
}
