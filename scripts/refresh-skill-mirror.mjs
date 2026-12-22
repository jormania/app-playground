// The Claude app's copies of the skills are pointers (.claude/skills/<name>/claude-ai-stub.md) that read
// SKILL.md from jsDelivr's mirror of `main`, and the mirror keeps what it has for up to 12 hours. This
// tells it to drop that, then waits until it serves what was pushed, so the next run follows the new
// text. Run by .github/workflows/refresh-skills.yml. By hand: `node scripts/refresh-skill-mirror.mjs`.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const MIRROR = /https:\/\/cdn\.jsdelivr\.net\/gh\/[\w.-]+\/[\w.-]+@main\/(\.claude\/skills\/[\w.-]+\/SKILL\.md)/

/** `[{ path, url }]`: what the pointers read, taken from the pointers themselves. */
export function mirrored(repo = REPO) {
  const dir = join(repo, '.claude/skills')
  return readdirSync(dir).map((name) => join(dir, name, 'claude-ai-stub.md')).filter((f) => existsSync(f)).map((f) => {
    const m = MIRROR.exec(readFileSync(f, 'utf8'))
    if (!m) throw new Error(`${f} names no SKILL.md on the mirror`)
    return { url: m[0], path: m[1] }
  })
}

/** Drops the mirror's copy of one file and waits for it to match. True once it does. */
export async function refresh({ url, text, fetchImpl = fetch, tries = 12, pause = 15_000, log = console.log }) {
  const same = async () => {
    // A failed read is "not yet", never "fine".
    try { const res = await fetchImpl(url, { cache: 'no-store' }); return res.ok && (await res.text()) === text } catch { return false }
  }
  for (let i = 0; i < tries; i++) {
    // Asked again now and then: the first can reach the mirror before GitHub shows it the new commit.
    if (i % 4 === 0) {
      try { log(`asked: ${(await fetchImpl(url.replace('//cdn.', '//purge.'))).status}`) } catch (err) { log(`asking failed: ${err.message}`) }
    }
    if (await same()) return true
    await new Promise((r) => setTimeout(r, pause))
  }
  return false
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let stale = 0
  for (const { path, url } of mirrored()) {
    const ok = await refresh({ url, text: readFileSync(join(REPO, path), 'utf8') })
    console.log(ok ? `${path}: the mirror has this version` : `::error::${path}: the mirror still serves an older version. Claude follows it for up to 12 hours.`)
    if (!ok) stale++
  }
  process.exit(stale ? 1 : 0)
}
