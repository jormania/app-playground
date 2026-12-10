// @vitest-environment happy-dom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChoiceChips } from './ChoiceChips'
import { ChoiceGroup, HintedAction } from './ChoiceGroup'

afterEach(cleanup)

const LENGTHS = [
  { value: '45', label: 'about 45 minutes', hint: 'Three works at most.' },
  { value: '60', label: 'about an hour' },
]

describe('ChoiceChips', () => {
  it('one: a named radio group, the chosen one checked and its hint said', async () => {
    const onChange = vi.fn()
    render(<ChoiceChips mode="one" label="How long you have" options={LENGTHS} value="45" onChange={onChange} />)
    expect(screen.getByRole('radiogroup', { name: 'How long you have' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'about 45 minutes' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Three works at most.')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'about an hour' }))
    expect(onChange).toHaveBeenCalledWith('60')
  })

  it('many: toggles, each pressed or not', async () => {
    const onChange = vi.fn()
    render(<ChoiceChips mode="many" label="Start from" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} value={['a']} onChange={onChange} />)
    expect(screen.getByRole('group', { name: 'Start from' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'A' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'B' }))
    expect(onChange).toHaveBeenLastCalledWith(['a', 'b'])
    await userEvent.click(screen.getByRole('button', { name: 'A' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('disabled: no choice can be made', () => {
    render(<ChoiceChips mode="one" label="L" options={LENGTHS} value="45" onChange={() => {}} disabled />)
    expect((screen.getByRole('radio', { name: 'about an hour' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('ChoiceGroup and HintedAction', () => {
  it('heads a row and says what an action does', () => {
    render(
      <ChoiceGroup heading="Ask the curator" description="Either way, your choices above go with it.">
        <HintedAction hint="Nothing is written until you pick one."><button type="button">Suggest three</button></HintedAction>
      </ChoiceGroup>,
    )
    expect(screen.getByRole('heading', { name: 'Ask the curator' })).toBeTruthy()
    expect(screen.getByText('Nothing is written until you pick one.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Suggest three' })).toBeTruthy()
  })
})
