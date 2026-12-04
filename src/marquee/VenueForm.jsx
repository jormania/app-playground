import { useEffect, useState } from 'react'
import { Button, Field, Modal, TextAreaField } from '../ds'
import { SelectField } from '../ds/components/SelectField'
import { validateVenue, suggestName, normalizeVenue, CATEGORIES, AREAS } from './venues.js'
import { getAdapter } from './adapters.js'
import SourceTestReport from './SourceTestReport.jsx'

const BLANK = { name: '', url: '', category: 'event', area: '', address: '', notes: '' }

/** Add or edit one venue.
 *
 *  The URL leads: paste it first and the adapter resolves from it, the name
 *  fills itself in, and the form says up front whether Marquee can actually read
 *  this site — rather than accepting anything and failing silently at scan time.
 */
export default function VenueForm({ open, venue, existing, onSave, onClose, onTest = null }) {
  const [draft, setDraft] = useState(BLANK)
  const [touchedName, setTouchedName] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState(null)
  // "Test source" (§9.98): one bounded read of the page as it would be
  // scanned, before anything is saved. The result belongs to the URL it was
  // run on — change the URL and it is no longer an answer about this venue.
  const [test, setTest] = useState(null) // { key, report } | { key, error }
  const [testing, setTesting] = useState(false)

  const editing = Boolean(venue?.id)

  useEffect(() => {
    if (!open) return
    setDraft(venue ? { ...BLANK, ...normalizeVenue(venue) } : BLANK)
    setTouchedName(Boolean(venue?.name))
    setSubmitted(false)
    setFailure(null)
    setTest(null)
  }, [open, venue])

  const check = validateVenue(draft, existing)
  const reader = getAdapter(check.venue.adapter)
  const testKey = `${check.venue.url}|${check.venue.adapter}|${check.venue.config ?? ''}`
  const current = test?.key === testKey ? test : null
  // A new venue the test could not read is added paused: a nightly check
  // would only knock on the same closed door. Resuming it is one tap.
  const addPaused = !editing && current?.report?.trust?.level === 'no'

  async function runTest() {
    if (!onTest || testing || !check.matched) return
    setTesting(true)
    const key = testKey
    try {
      setTest({ key, report: await onTest(check.venue) })
    } catch (err) {
      setTest({ key, error: err?.message || 'The test could not run.' })
    } finally {
      setTesting(false)
    }
  }

  function setUrl(url) {
    setDraft((d) => ({
      ...d,
      url,
      // Only autofill a name the user hasn't written themselves.
      name: touchedName ? d.name : suggestName(url),
    }))
  }

  async function submit(event) {
    event.preventDefault()
    setSubmitted(true)
    if (!check.ok || saving) return
    setSaving(true)
    setFailure(null)
    try {
      await onSave(addPaused ? { ...check.venue, status: 'paused' } : check.venue)
      onClose()
    } catch (err) {
      setFailure(err?.message || 'Could not save that venue.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} title={editing ? 'Edit venue' : 'Add a venue'} onClose={onClose}>
      <form onSubmit={submit} className="vform">
        <Field
          label="Programme page URL"
          required
          type="url"
          inputMode="url"
          placeholder="https://teatrul-excelsior.ro/program/"
          value={draft.url}
          onChange={(e) => setUrl(e.target.value)}
          hint="The listing page, not the venue’s homepage."
          error={submitted ? check.problemFor('url') : undefined}
        />

        {draft.url && (
          <p className={`reader ${check.matched ? 'reader--ok' : 'reader--warn'}`}>
            {check.matched
              ? `Read by the ${reader?.label} reader${check.venue.config ? ` (${check.venue.config})` : ''}.`
              : 'No built-in reader for this site.'}
            {reader?.note && check.matched ? ` ${reader.note}` : ''}
          </p>
        )}

        {onTest && draft.url && check.matched && !check.problemFor('url') && (
          <div className="vform__test">
            <Button type="button" variant="secondary" size="sm" onClick={runTest} disabled={testing || saving}>
              {testing ? 'Testing…' : current ? 'Test again' : 'Test source'}
            </Button>
            <span className="vform__testhint">One read of the page, as a check would make it. Nothing is saved.</span>
          </div>
        )}
        {current?.error && <p className="warn warn--stop" role="alert">{current.error}</p>}
        {current?.report && <SourceTestReport report={current.report} readerLabel={reader?.label} />}
        {addPaused && (
          <p className="warn">It will be added paused, so scheduled checks don’t keep trying a page they can’t read. You can still check it by hand, or resume it later.</p>
        )}

        <Field
          label="Venue name"
          required
          value={draft.name}
          onChange={(e) => { setTouchedName(true); setDraft((d) => ({ ...d, name: e.target.value })) }}
          hint="How it should read on a saved Wanderlist finding."
          error={submitted ? check.problemFor('name') : undefined}
        />

        <SelectField
          label="Saves as"
          value={draft.category ?? 'event'}
          onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
          hint="Wanderlist Category applied when you keep an event from here."
        >
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </SelectField>

        <SelectField
          label="Area"
          value={draft.area ?? ''}
          onChange={(e) => setDraft((d) => ({ ...d, area: e.target.value }))}
        >
          <option value="">—</option>
          {AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
        </SelectField>

        <Field
          label="Address"
          value={draft.address ?? ''}
          onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
          hint="Optional — but it makes a saved finding drop its map pin first try."
        />

        <TextAreaField
          label="Notes"
          rows={2}
          value={draft.notes ?? ''}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
        />

        {check.warnings.map((w) => <p key={w} className="warn">{w}</p>)}
        {submitted && check.problems.filter((p) => p.field === 'form').map((p) => (
          <p key={p.message} className="warn warn--stop" role="alert">{p.message}</p>
        ))}
        {failure && <p className="warn warn--stop" role="alert">{failure}</p>}

        <div className="vform__actions">
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : addPaused ? 'Add paused' : 'Add venue'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
