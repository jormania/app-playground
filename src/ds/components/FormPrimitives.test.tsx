// @vitest-environment happy-dom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FormError } from './FormError'
import { FormField } from './FormField'
import { SelectField } from './SelectField'

afterEach(cleanup)

describe('FormError', () => {
  it('shows the message as an alert', () => {
    render(<FormError error="Name is required" />)
    expect(screen.getByRole('alert').textContent).toBe('Name is required')
  })

  it.each([undefined, null, ''])('renders nothing for %j', (error) => {
    const { container } = render(<FormError error={error} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('FormField', () => {
  it('wires the label to the control by an explicit htmlFor', () => {
    render(
      <FormField label="Email" htmlFor="mail">
        <input id="mail" />
      </FormField>,
    )
    expect(screen.getByLabelText('Email').id).toBe('mail')
  })

  it('renders no label element when given no label', () => {
    const { container } = render(
      <FormField>
        <input />
      </FormField>,
    )
    expect(container.querySelector('label')).toBeNull()
  })

  it('marks a required field with a decorative asterisk and shows labelRight', () => {
    const { container } = render(
      <FormField label="Name" required labelRight="optional soon" htmlFor="n">
        <input id="n" />
      </FormField>,
    )
    expect(container.querySelector('[aria-hidden="true"]')?.textContent).toContain('*')
    expect(screen.getByText('optional soon')).toBeTruthy()
  })

  it('shows the hint when there is no error', () => {
    render(
      <FormField label="Name" hint="As on your card" htmlFor="n">
        <input id="n" />
      </FormField>,
    )
    expect(screen.getByText('As on your card')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows the error as an alert, in place of the hint', () => {
    render(
      <FormField label="Name" hint="As on your card" error="Too short" htmlFor="n">
        <input id="n" />
      </FormField>,
    )
    expect(screen.getByRole('alert').textContent).toBe('Too short')
    expect(screen.queryByText('As on your card')).toBeNull()
  })
})

describe('SelectField', () => {
  const options = [
    <option key="a" value="a">Apple</option>,
    <option key="b" value="b">Banana</option>,
  ]

  it('gives the select its label as accessible name, with or without an id', () => {
    render(<SelectField label="Fruit">{options}</SelectField>)
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toBeTruthy()
    cleanup()
    render(<SelectField label="Fruit" id="fruit">{options}</SelectField>)
    expect(screen.getByLabelText('Fruit').id).toBe('fruit')
  })

  it('passes the chosen value to onChange', async () => {
    const onChange = vi.fn()
    render(<SelectField label="Fruit" defaultValue="a" onChange={onChange}>{options}</SelectField>)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Fruit' }), 'b')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0].target.value).toBe('b')
  })

  it('reports an error with role=alert, aria-invalid and aria-describedby', () => {
    render(<SelectField label="Fruit" error="Pick one" id="f">{options}</SelectField>)
    const select = screen.getByRole('combobox', { name: 'Fruit' })
    expect(screen.getByRole('alert').textContent).toBe('Pick one')
    expect(select.getAttribute('aria-invalid')).toBe('true')
    expect(select.getAttribute('aria-describedby')).toBe('f-error')
  })

  it('points aria-describedby at the hint, and marks a required select', () => {
    render(<SelectField label="Fruit" hint="Any one" required id="f">{options}</SelectField>)
    const select = screen.getByRole('combobox', { name: 'Fruit' })
    expect(select.getAttribute('aria-describedby')).toBe('f-hint')
    expect(select.getAttribute('aria-required')).toBe('true')
    expect(select.getAttribute('aria-invalid')).toBeNull()
  })

  it('forwards the ref and className to the select', () => {
    let el: HTMLSelectElement | null = null
    render(<SelectField label="Fruit" className="extra" ref={(n) => { el = n }}>{options}</SelectField>)
    expect(el).toBe(screen.getByRole('combobox'))
    expect(el!.className).toContain('extra')
  })
})
