import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

function walk(d: string): string[] {
  return readdirSync(d).flatMap((n) => {
    const p = join(d, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

test('source never opens the microphone (no getUserMedia / enumerateDevices outside the self-test negative check)', () => {
  const offenders = walk('src')
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .filter((f) => !f.endsWith('selftest.ts')) // self-test deliberately calls getUserMedia to prove it is blocked
    .filter((f) => /getUserMedia|enumerateDevices|webkitGetUserMedia/.test(readFileSync(f, 'utf8')))
  assert.deepEqual(offenders, [])
})

test('main process only grants display-capture permission and uses loopback audio', () => {
  const m = readFileSync('src/main/index.ts', 'utf8')
  assert.match(m, /permission === 'display-capture'/)
  assert.match(m, /audio: 'loopback'/)
  assert.doesNotMatch(m, /audio: 'loopbackWithMute'/)
  assert.doesNotMatch(m, /types: \['window'/)
})
