// @vitest-environment happy-dom
// Settings → Test connection: the report names each resource and what's wrong
// with it, in the reader's language.
import { describe, test, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { ConnectionReport } from './SettingsModal.jsx'
import { makeT } from './i18n.js'

afterEach(cleanup)

const rows = (c) => [...c.querySelectorAll('.diagRow')].map((li) => li.textContent)

describe('ConnectionReport', () => {
  test('one line per resource, the failure named with its fix', () => {
    const { container } = render(<ConnectionReport t={makeT('ro')} status={{
      ok: false, usable: true, checks: [
        { resource: 'suggested', ok: true, empty: false },
        { resource: 'auth', ok: true, name: 'Acasă' },
        { resource: 'radar', ok: false, kind: 'notShared', status: 404 },
        { resource: 'findings', ok: true, empty: true },
      ],
    }} />)
    expect(rows(container)).toEqual([
      '✓Token — valid (Acasă)',
      '✕Baza Radar — negăsit — e partajat cu integrarea? (••• → Connections)',
      '✓Findings (Wanderlist) — accesibil, dar gol',
      '✓Pagina Suggested events — accesibil',
    ])
    expect(container.textContent).toContain('Merge, dar nu cu tot ce poate citi.')
  })

  test('a refused token, in English', () => {
    const { container } = render(<ConnectionReport t={makeT('en')} status={{
      ok: false, usable: false, checks: [
        { resource: 'auth', ok: false, kind: 'unauthorized', status: 401 },
        { resource: 'radar', ok: null, kind: 'skipped' },
        { resource: 'findings', ok: null, kind: 'skipped' },
        { resource: 'suggested', ok: null, kind: 'skipped' },
      ],
    }} />)
    expect(rows(container)[0]).toBe('✕Token — the token is wrong or was revoked.')
    expect(rows(container)[1]).toBe('–Radar database — not checked, the token didn’t pass.')
    expect(container.textContent).toContain('Radar-B can’t read Notion like this.')
  })

  test('a thrown error (no checks) is shown as an alert', () => {
    const { getByRole } = render(<ConnectionReport t={makeT('ro')} status={{ ok: false, checks: null, message: 'boom' }} />)
    expect(getByRole('alert').textContent).toBe('boom')
  })
})
