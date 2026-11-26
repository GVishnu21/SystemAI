import { DatabaseSync } from 'node:sqlite'
import type { SessionRow, SegmentRow, SearchHit, MessageRow } from '../shared/types.ts'

export class Store {
  private db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        summary TEXT
      );
      CREATE TABLE IF NOT EXISTS segments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        ts_ms INTEGER NOT NULL,
        text TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_segments_session ON segments(session_id, ts_ms);
      CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
        text, content='segments', content_rowid='id', tokenize='porter unicode61'
      );
      CREATE TRIGGER IF NOT EXISTS segments_ai AFTER INSERT ON segments BEGIN
        INSERT INTO segments_fts(rowid, text) VALUES (new.id, new.text);
      END;
      CREATE TRIGGER IF NOT EXISTS segments_ad AFTER DELETE ON segments BEGIN
        INSERT INTO segments_fts(segments_fts, rowid, text) VALUES ('delete', old.id, old.text);
      END;
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('user','assistant')),
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `)
  }

  createSession(title: string, now = Date.now()): number {
    const r = this.db.prepare('INSERT INTO sessions(title, started_at) VALUES (?, ?)').run(title, now)
    return Number(r.lastInsertRowid)
  }

  endSession(id: number, now = Date.now()): void {
    this.db.prepare('UPDATE sessions SET ended_at = ? WHERE id = ? AND ended_at IS NULL').run(now, id)
  }

  addSegment(sessionId: number, tsMs: number, text: string): number {
    const r = this.db
      .prepare('INSERT INTO segments(session_id, ts_ms, text) VALUES (?, ?, ?)')
      .run(sessionId, tsMs, text)
    return Number(r.lastInsertRowid)
  }

  listSessions(): SessionRow[] {
    return this.db
      .prepare(
        `SELECT s.id, s.title, s.started_at, s.ended_at, s.summary,
                (SELECT COUNT(*) FROM segments g WHERE g.session_id = s.id) AS segment_count
         FROM sessions s ORDER BY s.started_at DESC`
      )
      .all() as unknown as SessionRow[]
  }

  getSegments(sessionId: number): SegmentRow[] {
    return this.db
      .prepare('SELECT id, session_id, ts_ms, text FROM segments WHERE session_id = ? ORDER BY ts_ms, id')
      .all(sessionId) as unknown as SegmentRow[]
  }

  setSummary(sessionId: number, summary: string): void {
    this.db.prepare('UPDATE sessions SET summary = ? WHERE id = ?').run(summary, sessionId)
  }

  getSession(sessionId: number): SessionRow | undefined {
    return this.listSessions().find((s) => s.id === sessionId)
  }

  deleteSession(id: number): void {
    this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
  }

  addMessage(sessionId: number, role: 'user' | 'assistant', content: string, now = Date.now()): void {
    this.db
      .prepare('INSERT INTO messages(session_id, role, content, created_at) VALUES (?, ?, ?, ?)')
      .run(sessionId, role, content, now)
  }

  getMessages(sessionId: number): MessageRow[] {
    return this.db
      .prepare('SELECT id, session_id, role, content, created_at FROM messages WHERE session_id = ? ORDER BY id')
      .all(sessionId) as unknown as MessageRow[]
  }

  /** Turn free text into a safe FTS5 query: quoted prefix terms joined by AND. */
  static toFtsQuery(q: string): string | null {
    const terms = q.match(/[\p{L}\p{N}]+/gu)
    if (!terms || terms.length === 0) return null
    return terms.map((t) => `"${t}"*`).join(' AND ')
  }

  search(query: string, sessionId?: number, limit = 50): SearchHit[] {
    const fts = Store.toFtsQuery(query)
    if (!fts) return []
    const sql = `
      SELECT g.session_id, s.title AS session_title, g.id AS segment_id, g.ts_ms,
             snippet(segments_fts, 0, '[[', ']]', '…', 12) AS snippet
      FROM segments_fts JOIN segments g ON g.id = segments_fts.rowid
      JOIN sessions s ON s.id = g.session_id
      WHERE segments_fts MATCH ? ${sessionId ? 'AND g.session_id = ?' : ''}
      ORDER BY rank LIMIT ?`
    const args = sessionId ? [fts, sessionId, limit] : [fts, limit]
    return this.db.prepare(sql).all(...args) as unknown as SearchHit[]
  }

  close(): void {
    this.db.close()
  }
}
