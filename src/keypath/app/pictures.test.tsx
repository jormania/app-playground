// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Avatar } from './Avatar'
import { Emblem } from './Emblem'
import { AVATARS } from './profiles'
import { STICKERS } from './screens/stickers'

afterEach(cleanup)

it('draws every avatar a player can have', () => {
  for (const a of AVATARS) {
    const { container, unmount } = render(<Avatar of={a} />)
    expect(container.querySelector('svg')?.getAttribute('data-avatar'), a).toBe(a)
    unmount()
  }
})

it('shows an avatar it has no portrait for as it was saved', () => {
  expect(render(<Avatar of="🐝" />).container.textContent).toBe('🐝')
})

it('gives every badge its own picture, hidden from screen readers', () => {
  const { container } = render(<>{STICKERS.map((s) => <Emblem key={s.id} name={s.icon} />)}</>)
  const drawn = [...container.querySelectorAll('svg')]
  expect(new Set(drawn.map((d) => d.getAttribute('data-emblem'))).size).toBe(STICKERS.length)
  expect(drawn.every((d) => d.getAttribute('aria-hidden') === 'true')).toBe(true)
  // Two pictures on a page must not share a gradient or a clip.
  const ids = [...container.querySelectorAll('[id]')].map((e) => e.id)
  expect(new Set(ids).size).toBe(ids.length)
})
