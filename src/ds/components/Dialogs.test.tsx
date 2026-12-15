// @vitest-environment happy-dom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AlertModal, ConfirmModal, PromptModal } from './Dialogs'
import { Button } from './Button'

afterEach(cleanup)

/** The class list a Button of this variant renders, so "looks like a danger button" is
 *  asserted without depending on how the CSS module names its classes. */
function variantClass(variant: 'primary' | 'secondary' | 'danger') {
  const { unmount } = render(<Button variant={variant}>probe</Button>)
  const cls = screen.getByRole('button', { name: 'probe' }).className
  unmount()
  return cls
}

describe('ConfirmModal', () => {
  const base = { title: 'Delete it?', message: 'This cannot be undone.' }

  it('renders nothing while closed', () => {
    render(<ConfirmModal {...base} isOpen={false} onConfirm={() => {}} onCancel={() => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows the title and message, with default button labels', () => {
    render(<ConfirmModal {...base} isOpen onConfirm={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole('heading', { name: 'Delete it?' })).toBeTruthy()
    expect(screen.getByText('This cannot be undone.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('confirm fires onConfirm only; cancel fires onCancel only', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmModal {...base} isOpen confirmText="Delete" cancelText="Keep" onConfirm={onConfirm} onCancel={onCancel} />)
    await userEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('Escape cancels and never confirms', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmModal {...base} isOpen onConfirm={onConfirm} onCancel={onCancel} />)
    await userEvent.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('the confirm button is primary by default and danger when asked; cancel is secondary', () => {
    const primary = variantClass('primary')
    const danger = variantClass('danger')
    const secondary = variantClass('secondary')
    expect(danger).not.toBe(primary)

    const { rerender } = render(<ConfirmModal {...base} isOpen onConfirm={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toBe(primary)
    expect(screen.getByRole('button', { name: 'Cancel' }).className).toBe(secondary)

    rerender(<ConfirmModal {...base} isOpen variant="danger" onConfirm={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toBe(danger)
  })
})

describe('PromptModal', () => {
  const props = { title: 'Delete everything', message: 'Typed confirmation.', expectedValue: 'DELETE' }

  it('keeps confirm disabled until the exact phrase is typed', async () => {
    const onConfirm = vi.fn()
    render(<PromptModal {...props} isOpen onConfirm={onConfirm} onCancel={() => {}} />)
    const confirm = screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement
    const input = screen.getByLabelText("Type 'DELETE' to confirm")
    expect(confirm.disabled).toBe(true)
    await userEvent.type(input, 'delete')
    expect(confirm.disabled).toBe(true)
    await userEvent.clear(input)
    await userEvent.type(input, 'DELETE')
    expect(confirm.disabled).toBe(false)
    await userEvent.click(confirm)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('cancel fires onCancel, never onConfirm, and clears what was typed', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<PromptModal {...props} isOpen onConfirm={onConfirm} onCancel={onCancel} />)
    const input = screen.getByLabelText("Type 'DELETE' to confirm") as HTMLInputElement
    await userEvent.type(input, 'DELETE')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(input.value).toBe('')
  })

  it('is always a danger button', () => {
    render(<PromptModal {...props} isOpen onConfirm={() => {}} onCancel={() => {}} />)
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toBe(variantClass('danger'))
  })
})

describe('AlertModal', () => {
  it('renders nothing while closed', () => {
    render(<AlertModal isOpen={false} title="Heads up" message="Saved." onClose={() => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows its message and closes from the button, with a custom label', async () => {
    const onClose = vi.fn()
    render(<AlertModal isOpen title="Heads up" message="Saved." buttonText="Got it" onClose={onClose} />)
    expect(screen.getByText('Saved.')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('labels its button OK by default', () => {
    render(<AlertModal isOpen title="Heads up" message="Saved." onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'OK' })).toBeTruthy()
  })
})
