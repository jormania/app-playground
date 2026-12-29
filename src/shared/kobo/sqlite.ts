/**
 * Opening a Kobo's `KoboReader.sqlite` in the browser, with `sql.js` (SQLite as WASM). Nothing is uploaded.
 *
 * Kobo's schema is not a public API and has moved between firmware versions, so everything built on this asks
 * which columns are there (`tableColumns`) and only ever selects those.
 */
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'
// The wasm loading strategy differs by environment: a real browser needs an explicit servable URL, since
// Vite rewrites the module's on-disk location. Under Vitest (Node, no server for that URL) sql.js's own
// file-system default is what works. `VITEST` is set by the test runner itself, so this is not a guess.
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { withWal } from './wal'

const isTestEnv = typeof process !== 'undefined' && Boolean(process.env?.VITEST)
let sqlJsPromise: Promise<SqlJsStatic> | null = null
export function loadSqlJs(): Promise<SqlJsStatic> {
  // One that failed (offline, before the worker kept the file) is asked for again next time.
  sqlJsPromise ??= (isTestEnv ? initSqlJs() : initSqlJs({ locateFile: () => sqlWasmUrl })).catch((e) => { sqlJsPromise = null; throw e })
  return sqlJsPromise
}

export class KoboParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'KoboParseError'
  }
}

/**
 * Any SQLite file: a Kobo's, or Calibre's `metadata.db`. `wal` is its write-ahead log (`KoboReader.sqlite-wal`), where
 * there is one: the newest pages, which the main file doesn't have yet.
 */
export async function openDatabase(bytes: Uint8Array, wal?: Uint8Array | null): Promise<Database> {
  const SQL = await loadSqlJs()
  let db: Database | undefined
  try {
    db = new SQL.Database(wal?.length ? withWal(bytes, wal) : bytes)
    // A file that isn't a database opens without a word, and fails at the first question.
    db.exec('SELECT count(*) FROM sqlite_master')
    return db
  } catch {
    db?.close()
    throw new KoboParseError('This file could not be read as a SQLite database.')
  }
}

export const openKobo = openDatabase

export function tableColumns(db: Database, table: string): Set<string> {
  try {
    const [r] = db.exec(`PRAGMA table_info("${table}")`)
    if (!r) return new Set()
    const at = r.columns.indexOf('name')
    return new Set(r.values.map((row) => String(row[at])))
  } catch {
    return new Set()
  }
}

/** Rows as objects. */
export function rowsOf(db: Database, sql: string): Record<string, unknown>[] {
  const [r] = db.exec(sql)
  return r ? r.values.map((row) => Object.fromEntries(r.columns.map((c, i) => [c, row[i]]))) : []
}

/** Kobo writes "2026-05-01T12:34:56.000", with or without a Z: the day of it, or null. */
export function koboDay(value: unknown): string | null {
  const m = typeof value === 'string' ? /^(\d{4})-\d{2}-\d{2}/.exec(value) : null
  // 1970 and before is a clock that was never set.
  return m && Number(m[1]) > 1999 ? m[0] : null
}
