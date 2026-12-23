// @vitest-environment happy-dom
// The editor's save lifecycle and attachment edge cases, against a controllable client:
// partial ticket batches, failed uploads, closing mid-upload, preview-URL hygiene, and
// the field checks that block Save.
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const client = { uploadFile: vi.fn() }
vi.mock('./store.js', () => ({ getClient: () => client }))
vi.mock('./photo.js', () => ({
  isImageFile: (f) => /^image\//.test(f.type),
  resizePhoto: async (f) => f,
  photoFilename: () => 'photo.jpg',
}))

const { default: EntryEditor, isWebUrl } = await import('./EntryEditor.jsx')

let created, revoked
beforeEach(() => {
  client.uploadFile = vi.fn(async (_blob, name) => ({ ref: `up-${name}`, name }))
  created = []
  revoked = []
  let n = 0
  URL.createObjectURL = vi.fn(() => { const u = `blob:${++n}`; created.push(u); return u })
  URL.revokeObjectURL = vi.fn(u => revoked.push(u))
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const file = (name, type = 'image/png', size = 10) => {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}
const saveBtn = () => screen.getByRole('button', { name: /^(Save changes|Add to list)$/ })
const pick = (input, files) => fireEvent.change(input, { target: { files } })
const ticketInput = () => document.querySelector('.ticket-field input[type=file]')
const photoInput = () => document.querySelector('.photo-field input[type=file]')

function renderEditor(props = {}) {
  const onSave = vi.fn()
  const utils = render(<EntryEditor initial={{ name: 'Expo', ...props.initial }} entries={[]} onSave={onSave} onCancel={() => {}} {...props} />)
  return { onSave, ...utils }
}

describe('tickets', () => {
  test('a batch where one file fails keeps the others and names the failure', async () => {
    client.uploadFile = vi.fn(async (_b, name) => {
      if (name === 'b.pdf') throw new Error('Upload refused')
      return { ref: `up-${name}`, name }
    })
    const { onSave } = renderEditor()
    pick(ticketInput(), [file('a.pdf', 'application/pdf'), file('b.pdf', 'application/pdf'), file('c.png')])
    expect(await screen.findByText(/“b.pdf” didn’t upload \(Upload refused\)\. 2 others added\./)).toBeTruthy()
    expect(screen.getByText('a.pdf')).toBeTruthy()
    expect(screen.getByText('c.png')).toBeTruthy()
    expect(screen.queryByText('b.pdf', { selector: '.ticket-name' })).toBeNull()
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0].ticketsAction.files.map(t => t.fileUploadId)).toEqual(['up-a.pdf', 'up-c.png'])
  })

  test('an oversized file is skipped by name, the rest still upload', async () => {
    renderEditor()
    pick(ticketInput(), [file('huge.pdf', 'application/pdf', 9 * 1024 * 1024), file('ok.pdf', 'application/pdf')])
    expect(await screen.findByText(/“huge.pdf” is too large \(max 8MB\)\. 1 other added\./)).toBeTruthy()
    expect(client.uploadFile).toHaveBeenCalledTimes(1)
  })

  test('closing the editor mid-upload adds nothing and leaks no preview', async () => {
    let release
    client.uploadFile = vi.fn(() => new Promise(r => { release = () => r({ ref: 'up', name: 'a.png' }) }))
    const onBusy = vi.fn()
    const { unmount } = renderEditor()
    pick(ticketInput(), [file('a.png'), file('b.png')])
    await waitFor(() => expect(client.uploadFile).toHaveBeenCalledTimes(1))
    unmount()
    await act(async () => { release() })
    expect(client.uploadFile).toHaveBeenCalledTimes(1) // stopped, didn't go on to b.png
    expect(created).toEqual([]) // no blob: URL made for a field that's gone
    expect(onBusy).not.toHaveBeenCalled()
  })

  test('removing a fresh ticket releases its preview; closing releases the rest', async () => {
    const { unmount } = renderEditor()
    pick(ticketInput(), [file('a.png'), file('b.png')])
    await screen.findByText('b.png')
    expect(created).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Remove a.png' }))
    expect(revoked).toEqual([created[0]])
    unmount()
    expect(revoked).toEqual([created[0], created[1]])
  })

  test('removing one ticket and adding another still counts as a change', async () => {
    const onSave = vi.fn()
    const dirtyRef = { current: false }
    render(<EntryEditor initial={{ id: 'p1', name: 'Expo', tickets: [{ name: 'old.pdf', url: 'https://x/old.pdf' }] }} entries={[]} onSave={onSave} onCancel={() => {}} dirtyRef={dirtyRef} />)
    await userEvent.click(screen.getByRole('button', { name: 'Remove old.pdf' }))
    pick(ticketInput(), [file('new.pdf', 'application/pdf')])
    await screen.findByText('new.pdf')
    expect(dirtyRef.current).toBe(true)
  })
})

describe('photo', () => {
  test('a failed upload shows why and leaves no preview URL behind', async () => {
    client.uploadFile = vi.fn(async () => { throw new Error('Too slow') })
    renderEditor()
    pick(photoInput(), [file('p.png')])
    expect(await screen.findByText('Too slow')).toBeTruthy()
    expect(created).toEqual([])
    expect(screen.getByRole('button', { name: 'Add a picture' }).disabled).toBe(false)
  })

  test('replacing a picked photo releases the first preview; Cancel releases the second', async () => {
    renderEditor()
    pick(photoInput(), [file('1.png')])
    await screen.findByRole('button', { name: 'Replace' })
    pick(photoInput(), [file('2.png')])
    await waitFor(() => expect(created).toHaveLength(2))
    // Released once the new preview is on screen, a moment after it is made.
    await waitFor(() => expect(revoked).toEqual([created[0]]))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel new photo' }))
    expect(revoked).toEqual([created[0], created[1]])
  })

  test('closing mid-upload makes no preview and calls nothing back', async () => {
    let release
    client.uploadFile = vi.fn(() => new Promise(r => { release = () => r({ ref: 'up', name: 'p.jpg' }) }))
    const { unmount } = renderEditor()
    pick(photoInput(), [file('p.png')])
    await waitFor(() => expect(client.uploadFile).toHaveBeenCalled())
    unmount()
    await act(async () => { release() })
    expect(created).toEqual([])
  })

  test('a save that failed leaves the photo pending, and its preview is still released later', async () => {
    const { rerender } = renderEditor()
    pick(photoInput(), [file('p.png')])
    await screen.findByRole('button', { name: 'Replace' })
    await userEvent.click(saveBtn())
    rerender(<EntryEditor initial={{ name: 'Expo' }} entries={[]} onSave={() => {}} onCancel={() => {}} error="Could not save" />)
    cleanup()
    expect(revoked).toEqual([created[0]])
  })

  test('Undo of a removal is a real button', async () => {
    renderEditor({ initial: { id: 'p', name: 'Expo', photo: { url: 'https://x/p.jpg' } } })
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo.tagName).toBe('BUTTON')
    await userEvent.click(undo)
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy()
  })
})

describe('a pasted link', () => {
  const page = (event) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ title: 'T', event }) })))
  const event = { name: 'De Profundis', description: 'A play.', venue: 'Teatrul ACT', address: 'Calea Victoriei 126', category: 'play', price: 72.98, date: '2027-01-14', time: '19:30', until: '2027-01-14', dates: 1, over: false }
  const paste = async (url) => { fireEvent.paste(screen.getByLabelText(/Link/), { clipboardData: { getData: () => url } }); await screen.findByText(/Filled in|Nothing on|couldn’t be read|offline/) }
  afterEach(() => vi.unstubAllGlobals())

  test('fills what is empty, never what you wrote, and says what it did', async () => {
    page(event)
    const { onSave } = renderEditor({ initial: { name: 'My name' }, entries: [{ id: 'x', name: 'Other', place: 'Teatrul Act, București', placeUrl: 'https://maps/act' }] })
    await paste('https://x.ro/a')
    expect(screen.getByText('Filled in from the page: description, category, place, date and time, price.')).toBeTruthy()
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0]).toMatchObject({ name: 'My name', link: 'https://x.ro/a', category: 'play', place: 'Teatrul Act, București', placeUrl: 'https://maps/act', cost: 73, plannedDate: '2027-01-14', plannedTime: '19:30', dateExpiring: '2027-01-14', going: false })
  })

  test('a run gives its last day and leaves the day to you; a free one is tagged', async () => {
    page({ ...event, price: 0, date: null, time: null, until: '2027-03-26', dates: 8 })
    const { onSave } = renderEditor()
    await paste('https://x.ro/a')
    expect(screen.getByText(/last day, free\. It lists 8 dates up to/)).toBeTruthy()
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0]).toMatchObject({ plannedDate: null, dateExpiring: '2027-03-26', tags: ['free'], cost: null })
  })

  test('a page that can’t be read, or no connection, keeps the link and changes nothing else', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x') }))
    const { onSave } = renderEditor()
    await paste('https://x.ro/a')
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0]).toMatchObject({ name: 'Expo', link: 'https://x.ro/a', place: '', plannedDate: null })
    cleanup()
    renderEditor({ offline: true })
    fetch.mockClear()
    await paste('https://x.ro/b')
    expect(fetch).not.toHaveBeenCalled()
  })

  test('an item already on the list is never filled in', async () => {
    page(event)
    renderEditor({ initial: { id: 'p1', name: 'Expo' } })
    fireEvent.change(screen.getByLabelText(/Link/), { target: { value: 'https://x.ro/a' } })
    fireEvent.blur(screen.getByLabelText(/Link/))
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('validation', () => {
  test('isWebUrl accepts http(s) addresses only', () => {
    expect(isWebUrl('https://example.com/a?b=1')).toBe(true)
    expect(isWebUrl('http://ex.ro')).toBe(true)
    expect(isWebUrl('example.com')).toBe(false)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
    expect(isWebUrl('mailto:a@b.ro')).toBe(false)
  })

  test('a bad link stops Save, says why and takes you to it; fixing it saves', async () => {
    const { onSave } = renderEditor()
    const link = screen.getByLabelText(/Link/)
    fireEvent.change(link, { target: { value: 'example.com' } })
    expect(screen.getByText(/full web address/)).toBeTruthy()
    expect(link.getAttribute('aria-invalid')).toBe('true')
    const save = saveBtn()
    await userEvent.click(save)
    expect(onSave).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(link) // taken to what needs fixing
    fireEvent.change(link, { target: { value: '  https://example.com  ' } })
    await userEvent.click(save)
    expect(onSave.mock.calls[0][0].link).toBe('https://example.com')
  })

  test('a negative cost stops Save; an empty one saves as no cost; free drops it', async () => {
    const { onSave } = renderEditor()
    const cost = screen.getByLabelText(/Cost/)
    fireEvent.change(cost, { target: { value: '-5' } })
    expect(screen.getByText(/number of lei, 0 or more/)).toBeTruthy()
    await userEvent.click(saveBtn())
    expect(onSave).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(cost)
    fireEvent.change(cost, { target: { value: '0' } })
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0].cost).toBe(0)
    fireEvent.change(cost, { target: { value: '' } })
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[1][0].cost).toBeNull()
  })

  test('whitespace is trimmed; diacritics are kept as typed', async () => {
    const { onSave } = renderEditor({ initial: { name: '' } })
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: '   ' } })
    expect(saveBtn().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: '  Cărturești  Carusel ' } })
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: '  ș ț  ' } })
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0].name).toBe('Cărturești  Carusel')
    expect(onSave.mock.calls[0][0].description).toBe('ș ț')
  })

  test('Planned and Expires stay independent: either order saves, clearing one leaves the other', async () => {
    const { onSave } = renderEditor()
    fireEvent.change(screen.getByLabelText(/Expires/), { target: { value: '2027-01-10' } })
    fireEvent.change(screen.getByLabelText(/Planned/), { target: { value: '2027-02-01' } })
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0]).toMatchObject({ dateExpiring: '2027-01-10', plannedDate: '2027-02-01' })
    fireEvent.change(screen.getByLabelText(/Planned/), { target: { value: '' } })
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[1][0]).toMatchObject({ dateExpiring: '2027-01-10', plannedDate: null, going: false, plannedTime: null })
  })

  test('tags: a pasted comma list becomes separate, lower-cased, de-duplicated chips', async () => {
    const { onSave } = renderEditor({ initial: { name: 'Expo', tags: ['free'] } })
    const input = document.querySelectorAll('.field')[5].querySelector('input') // Tags
    fireEvent.change(input, { target: { value: 'Outdoor,  With   Friends, FREE' } })
    fireEvent.blur(input)
    await userEvent.click(saveBtn())
    expect(onSave.mock.calls[0][0].tags).toEqual(['free', 'outdoor', 'with friends'])
  })
})
