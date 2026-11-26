import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Store } from '../src/main/db.ts'

test('sessions, segments, FTS search, cascade delete', () => {
  const s = new Store(':memory:')
  const a = s.createSession('Lecture on photosynthesis', 1000)
  const b = s.createSession('Podcast about rockets', 2000)
  s.addSegment(a, 0, 'Chlorophyll absorbs light energy in the chloroplast.')
  s.addSegment(a, 5000, 'The Calvin cycle produces glucose.')
  s.addSegment(b, 0, 'The rocket engine burns liquid oxygen.')

  assert.equal(s.listSessions().length, 2)
  assert.equal(s.getSegments(a).length, 2)

  const hits = s.search('chloroplasts glucose')   // porter stemming + AND
  assert.equal(hits.length, 0)                    // different segments => AND fails
  const h2 = s.search('calvin')
  assert.equal(h2.length, 1)
  assert.equal(h2[0].session_id, a)
  assert.match(h2[0].snippet, /\[\[Calvin\]\]/)
  assert.equal(s.search('rocket', a).length, 0)    // scoped to session
  assert.equal(s.search('rockets').length, 1)      // stemming
  assert.deepEqual(s.search('"; DROP TABLE x; --').length, 0) // injection-safe

  s.addMessage(a, 'user', 'q'); s.addMessage(a, 'assistant', 'a')
  assert.equal(s.getMessages(a).length, 2)
  s.setSummary(a, 'sum'); assert.equal(s.getSession(a)?.summary, 'sum')
  s.endSession(a, 3000); assert.equal(s.getSession(a)?.ended_at, 3000)

  s.deleteSession(a)
  assert.equal(s.getSegments(a).length, 0)
  assert.equal(s.search('calvin').length, 0)       // FTS cleaned by trigger
  assert.equal(s.getMessages(a).length, 0)
})
