// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { NotionPanel, type NotionValues } from './NotionPanel'
import { ReminderPanel } from './ReminderPanel'
import { BackupReminder, backupIsDue } from './BackupReminder'
import { KeepData } from './KeepData'
import { SyncBanner } from './SyncBanner'
import { useConfirm } from './useConfirm'
import { Dictated } from './Dictated'

const DAY = 86_400_000
const ID = 'aaaaaaaabbbbccccddddeeeeeeeeeeee'
const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('NotionPanel', () => {
  const links = [{ key: 'db', label: 'Games database' }]
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Notion token'), { target: { value: ' ntn_x ' } })
    fireEvent.change(screen.getByLabelText('Games database'), { target: { value: ID } })
  }

  it('tests first, saves what passed, and trims it', async () => {
    const order: string[] = []
    const test = vi.fn(async () => { order.push('test'); return { ok: true, message: 'Connected. 4 games.' } })
    const onSave = vi.fn((_: NotionValues) => { order.push('save') })
    render(<NotionPanel saved={{ token: '', db: '' }} links={links} connected={false} test={test} onSave={onSave} />)
    expect((button('Test and connect') as HTMLButtonElement).disabled).toBe(true)
    fill()
    fireEvent.click(button('Test and connect'))
    expect(await screen.findByText('Connected. 4 games.')).toBeTruthy()
    expect(order).toEqual(['test', 'save'])
    expect(onSave).toHaveBeenCalledWith({ token: 'ntn_x', db: ID })
  })

  it('keeps nothing after a failed test, unless told to', async () => {
    const onSave = vi.fn()
    render(<NotionPanel saved={{ token: '', db: '' }} links={links} connected={false} test={async () => { throw new Error('API token is invalid.') }} onSave={onSave} />)
    fill()
    fireEvent.click(button('Test and connect'))
    expect(await screen.findByText('API token is invalid.')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(button('Save it anyway'))
    await waitFor(() => expect(onSave).toHaveBeenCalled())
  })

  it('refuses a link that isn’t one before asking Notion', () => {
    const test = vi.fn()
    render(<NotionPanel saved={{ token: '', db: '' }} links={links} connected={false} test={test} onSave={vi.fn()} />)
    fill()
    fireEvent.change(screen.getByLabelText('Games database'), { target: { value: 'my games' } })
    expect((button('Test and connect') as HTMLButtonElement).disabled).toBe(true)
  })

  it('says when it is on the Cabinet’s token, and stops once it has its own', () => {
    localStorage.setItem('notion:token', '"ntn_all"')
    const panel = (token: string) => <NotionPanel saved={{ token, db: ID }} links={links} connected test={vi.fn()} onSave={vi.fn()} />
    const { rerender } = render(panel('ntn_all'))
    expect(screen.getByText(/Uses the Notion token you keep in the Cabinet/)).toBeTruthy()
    rerender(panel('ntn_mine'))
    expect(screen.queryByText(/Uses the Notion token/)).toBeNull()
  })

  it('once connected, asks before it disconnects', () => {
    const leave = vi.fn()
    render(<NotionPanel saved={{ token: 'ntn_x', db: ID }} links={links} connected test={vi.fn()} onSave={vi.fn()} onDisconnect={leave} />)
    expect(screen.queryByLabelText('Notion token')).toBeNull()
    fireEvent.click(button('Disconnect'))
    expect(leave).not.toHaveBeenCalled()
    fireEvent.click(button('Disconnect'))
    expect(leave).toHaveBeenCalled()
  })
})

describe('ReminderPanel', () => {
  const allow = (answer: NotificationPermission, start: NotificationPermission = 'default') => {
    class N { static permission = start; static requestPermission = async () => (N.permission = answer) }
    vi.stubGlobal('Notification', N)
  }
  function One({ start = false, changed }: { start?: boolean; changed: (on: boolean) => void }) {
    const [on, setOn] = useState(start)
    return <ReminderPanel what="At nine." items={[{ id: 'a', label: 'Nudge', on, onChange: (v) => { setOn(v); changed(v) } }]} />
  }

  it('turns on only once the browser allows it', async () => {
    allow('granted')
    const changed = vi.fn()
    render(<One changed={changed} />)
    fireEvent.click(screen.getByRole('switch'))
    await waitFor(() => expect(changed).toHaveBeenCalledWith(true))
  })
  it('stays off and says why when it is blocked', async () => {
    allow('denied')
    const changed = vi.fn()
    render(<One changed={changed} />)
    fireEvent.click(screen.getByRole('switch'))
    expect(await screen.findByText(/Notifications are blocked/)).toBeTruthy()
    expect(changed).not.toHaveBeenCalled()
  })
  it('on, but never asked: says so and offers to ask', async () => {
    allow('granted')
    const changed = vi.fn()
    render(<One start changed={changed} />)
    fireEvent.click(button('Allow notifications'))
    await waitFor(() => expect(changed).toHaveBeenCalledWith(true))
    await waitFor(() => expect(screen.queryByText(/Waiting for/)).toBeNull())
  })
})

describe('BackupReminder', () => {
  it('counts a month from the last backup, or from the first thing worth one', () => {
    const now = Date.now()
    expect(backupIsDue('x', null, now)).toBe(false)
    expect(backupIsDue('x', null, now + 31 * DAY)).toBe(true)
    expect(backupIsDue('x', new Date(now).toISOString(), now + 20 * DAY)).toBe(false)
    expect(backupIsDue('x', new Date(now).toISOString(), now + 31 * DAY)).toBe(true)
  })
  it('saves there, or goes away for a fortnight', async () => {
    const source = { last: () => null, save: vi.fn(async () => 'downloaded' as const) }
    const { unmount } = render(<BackupReminder app="x" source={source} worth due what="your games" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('note')).toBeNull()
    unmount()
    render(<BackupReminder app="x" source={source} worth due what="your games" />)
    await act(async () => {})
    expect(screen.queryByRole('note')).toBeNull()
    render(<BackupReminder app="y" source={source} worth due what="your games" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Save a backup' }))
    await waitFor(() => expect(source.save).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('note')).toBeNull())
  })
})

describe('KeepData', () => {
  it('asks the browser, and says what it answered', async () => {
    vi.stubGlobal('navigator', { storage: { persisted: async () => false, persist: async () => true } })
    render(<KeepData />)
    fireEvent.click(await screen.findByRole('button'))
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull())
  })
})

describe('SyncBanner', () => {
  it('is nothing when all is well', () => {
    expect(render(<SyncBanner offline={false} />).container.innerHTML).toBe('')
  })
  it('asks before a change is dropped', () => {
    const drop = vi.fn()
    render(<SyncBanner offline={false} stuck={[{ id: '1', name: 'Loom', why: 'Refused', actions: [{ label: 'Discard', ask: 'It will be lost.', onClick: drop }] }]} />)
    fireEvent.click(button('Discard'))
    expect(drop).not.toHaveBeenCalled()
    fireEvent.click(button('Discard'))
    expect(drop).toHaveBeenCalled()
  })
})

describe('useConfirm', () => {
  it('waits for the answer, and leaving is a no', async () => {
    const heard: boolean[] = []
    function Asks() {
      const [ask, question] = useConfirm()
      return question
        ? <button onClick={() => question.answer(true)}>{question.yes}</button>
        : <button onClick={() => void ask({ title: 'Sure?', message: '', yes: 'Go' }).then((a) => heard.push(a))}>ask</button>
    }
    const { unmount } = render(<Asks />)
    fireEvent.click(button('ask'))
    fireEvent.click(button('Go'))
    await waitFor(() => expect(heard).toEqual([true]))
    fireEvent.click(await screen.findByRole('button', { name: 'ask' }))
    unmount()
    await waitFor(() => expect(heard).toEqual([true, false]))
  })
})

describe('Dictated', () => {
  it('shows no microphone where the browser can’t hear', () => {
    render(<Dictated value="" onChange={() => {}}><input aria-label="Note" /></Dictated>)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
