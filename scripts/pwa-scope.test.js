// Every app in this repo shares one origin, so anything a PWA claims at the root claims
// all of them. A root-scoped install owns every URL on the origin from the OS: Chrome
// answers "already installed" for any app, and opens pages never installed as a PWA.
// One such install exists (a Radar-B WebAPK Chrome minted without reading its manifest,
// see CABINET.md) and only the device can remove it; these rules keep the repo from
// making another.
//
// - Manifests. Each needs an id and a scope narrower than "/".
// - Service worker registrations. Lexi5 registered with no scope, which for a worker at
//   the site root means "/" — the same registration Touch Grass's /sw.js holds, so each
//   visit swapped the other's worker out.
// - Cache cleanup. Cache Storage is origin-wide too; eleven workers deleted every cache
//   that wasn't their own on activate, wiping the other apps' offline copies. How the workers
//   behave is checked by running them, in sw-core.test.js.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { join, resolve } from 'path'

const REPO = resolve(__dirname, '..')
const PUBLIC = join(REPO, 'public')

// /sw.js is the legacy Touch Grass worker, shared at the root by design with the static
// Touch Grass pages (see its header comment). The only root-scoped worker allowed.
const ROOT_WORKERS = new Set(['/sw.js'])

const manifests = readdirSync(PUBLIC).filter((f) => f.endsWith('.webmanifest'))

describe('web app manifests', () => {
  it.each(manifests)('%s declares a narrow scope and an id', (file) => {
    const m = JSON.parse(readFileSync(join(PUBLIC, file), 'utf8'))
    expect(m.id, 'without an id Chrome derives one from start_url, and a later move orphans the install').toBeTruthy()
    expect(m.scope, 'an omitted scope defaults to the start_url directory, which here is "/"').toBeTruthy()
    expect(m.scope).not.toBe('/')
    expect(m.start_url.startsWith(m.scope), 'start_url must sit inside scope').toBe(true)
  })

  // When an install does claim the whole origin, its splash shows on every app's launch.
  // With one shared icon that splash is the same neutral snowflake whichever app it is
  // (CLAUDE.md, "PWA icon"). Home-screen icons are the same icon too; Android has no
  // separate splash icon.
  it.each(manifests)('%s uses the shared Cone of Cold icon', (file) => {
    const m = JSON.parse(readFileSync(join(PUBLIC, file), 'utf8'))
    const srcs = m.icons.map((i) => i.src).sort()
    expect(srcs).toEqual(['/coneofcold-icon-192.png', '/coneofcold-icon-512-maskable.png', '/coneofcold-icon-512.png'])
    for (const sc of m.shortcuts ?? []) for (const i of sc.icons ?? []) expect(i.src).toBe('/coneofcold-icon-192.png')
  })

  it('Sol Odyssey, whose manifest vite.config.js generates, uses it too', () => {
    const cfg = readFileSync(join(REPO, 'vite.config.js'), 'utf8')
    const icons = cfg.slice(cfg.indexOf("name: 'Sol Odyssey'")).match(/icons: \[([\s\S]*?)\]/)[1]
    expect(icons).toContain('/coneofcold-icon-192.png')
    expect(icons).not.toMatch(/sol-odyssey-icon/)
  })
})

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else if (/\.(jsx?|tsx?)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(p)
  }
  return out
}

describe('service worker registrations', () => {
  const textOf = (file) => readFileSync(join(REPO, file), 'utf8')
  const registers = (file) => /serviceWorker\s*\.register\(/.test(textOf(file))

  // src/shared/startApp.tsx registers in production only, each worker on its own page only
  // (startApp.test.tsx). A second place that registers would be outside both rules.
  it('happens in one place under src/', () => {
    expect(walk(join(REPO, 'src')).map((f) => f.slice(REPO.length + 1)).filter(registers)).toEqual(['src/shared/startApp.tsx'])
  })

  const pages = readdirSync(REPO).filter((f) => f.endsWith('.html') && /src="\/src\/[^/"]+\/main\.[jt]sx"/.test(textOf(f)))

  it('finds the apps it is meant to check', () => {
    expect(pages.length).toBeGreaterThan(20)
  })

  it.each(pages)('%s starts its own app, with a worker of its own', (page) => {
    const main = textOf(page).match(/src="\/(src\/[^/"]+\/main\.[jt]sx)"/)[1]
    const code = textOf(main)
    expect(code).toContain(`page: '/${page}'`)
    const worker = code.match(/worker: '\/([^']+)'/)[1]
    const generated = readFileSync(join(REPO, 'vite.config.js'), 'utf8').includes(`filename: '${worker}'`)
    expect(generated || readdirSync(PUBLIC).includes(worker), `${worker} exists`).toBe(true)
    if (ROOT_WORKERS.has(`/${worker}`)) expect(page).toBe('touch-grass-react.html')
  })

  it('no two apps share a worker', () => {
    const workers = pages.map((p) => textOf(textOf(p).match(/src="\/(src\/[^/"]+\/main\.[jt]sx)"/)[1]).match(/worker: '([^']+)'/)[1])
    expect(new Set(workers).size).toBe(workers.length)
  })

  // The static pages are served untransformed, so they register for themselves.
  it('static pages scope every worker except the legacy shared root one', () => {
    const files = [...readdirSync(REPO).filter((f) => f.endsWith('.html')), ...readdirSync(PUBLIC).filter((f) => f.endsWith('.html')).map((f) => `public/${f}`)]
    const calls = files.flatMap((file) => [...textOf(file).matchAll(/serviceWorker\s*\.register\(\s*'([^']+)'([^)]*)\)/g)].map((m) => ({ file, script: m[1], args: m[2] })))
    expect(calls.length).toBeGreaterThan(0)
    expect(calls.filter((c) => !ROOT_WORKERS.has(c.script) && !/scope\s*:/.test(c.args))).toEqual([])
  })
})
