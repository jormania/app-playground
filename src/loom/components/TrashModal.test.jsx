// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { LexiconProvider } from '../lib/lexiconContext.jsx'
import TrashModal from './TrashModal.jsx'

const GONE = { id: 'g', title: 'Long walk', skein: 'Body', day: '2026-12-07', order: 0, done: false }
const BACK = { id: 'b', title: 'Already back', skein: null, day: null, order: 0, done: false }

const show = (props) => render(
  <LexiconProvider>
    <TrashModal open mode="live" onClose={() => {}} threads={[BACK]} {...props} />
  </LexiconProvider>,
)

afterEach(cleanup)

describe('TrashModal', () => {
  it('lists trashed threads, hiding any already back on the board', async () => {
    show({ listTrashed: vi.fn(async () => [GONE, BACK]), restoreThread: vi.fn() })
    expect(await screen.findByText('Long walk')).toBeTruthy()
    expect(screen.getByText('Body · Mon 7 Dec')).toBeTruthy()
    expect(screen.queryByText('Already back')).toBeNull()
  })

  it('restores at the bottom of its groups and drops the row from the list', async () => {
    const restoreThread = vi.fn(async () => true)
    show({ listTrashed: vi.fn(async () => [GONE]), restoreThread })
    fireEvent.click(await screen.findByRole('button', { name: 'Re-spin' }))
    await waitFor(() => expect(screen.queryByText('Long walk')).toBeNull())
    expect(restoreThread).toHaveBeenCalledWith(GONE, 0)
  })

  it('keeps the row when the restore fails', async () => {
    show({ listTrashed: vi.fn(async () => [GONE]), restoreThread: vi.fn(async () => false) })
    fireEvent.click(await screen.findByRole('button', { name: 'Re-spin' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Re-spin' }).disabled).toBe(false))
    expect(screen.getByText('Long walk')).toBeTruthy()
  })

  it('shows the empty line', async () => {
    show({ listTrashed: vi.fn(async () => []), restoreThread: vi.fn() })
    expect(await screen.findByText(/Nothing unravelled lately/)).toBeTruthy()
  })
})
