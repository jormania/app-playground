import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { melodyFile } from '../src/keypath/engine/testing/smfBuilder.ts'

// The checker behind the keypath-songs skill, on invented files: it must go on
// loading the app's own readers, wherever they move.
const dir = mkdtempSync(join(tmpdir(), 'keypath-check-test-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

it('says how each file would come into KeyPath, and what to look at', () => {
  const tune = melodyFile([60, 62, 64, 65, 67, 69, 67, 64].map((p) => [p, 1]))
  writeFileSync(join(dir, 'a tune.mid'), tune)
  writeFileSync(join(dir, 'b copy.mid'), tune)
  writeFileSync(join(dir, 'c list.txt'), 'eggs')
  const out = execFileSync(process.execPath, ['scripts/keypath-check-songs.mjs', dir], { encoding: 'utf8' })
  expect(out).toMatch(/a tune\.mid\n {4}“a tune” · Easy · right 8, left 0 notes/)
  expect(out).toContain('one hand only')
  expect(out).toContain('the same music as a tune.mid: KeyPath skips it')
  expect(out).toMatch(/✗ c list\.txt\n {4}won’t open: not-midi/)
  expect(out).toContain('3 files, 3 to look at')
}, 30_000)
