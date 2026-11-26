import { app, safeStorage } from 'electron'
import { join } from 'node:path'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'

type Which = 'deepgram' | 'anthropic' | 'free'
const envKey = (w: Which) => (w === 'deepgram' ? process.env.DEEPGRAM_API_KEY : w === 'anthropic' ? process.env.ANTHROPIC_API_KEY : process.env.FREE_LLM_API_KEY)
const file = (w: Which) => join(app.getPath('userData'), `secret.${w}.bin`)

/** API keys are encrypted with Windows DPAPI (via Electron safeStorage). They never reach the renderer. */
export const secrets = {
  available: () => safeStorage.isEncryptionAvailable(),
  has: (w: Which) => existsSync(file(w)) || !!envKey(w),
  set(w: Which, value: string) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('OS encryption is unavailable; refusing to store the key in plaintext.')
    writeFileSync(file(w), safeStorage.encryptString(value.trim()))
  },
  get(w: Which): string | null {
    // env var fallback is for development/testing only
    const env = envKey(w)
    if (env) return env
    if (!existsSync(file(w))) return null
    try {
      return safeStorage.decryptString(readFileSync(file(w)))
    } catch {
      return null
    }
  },
  clear(w: Which) {
    if (existsSync(file(w))) unlinkSync(file(w))
  }
}
