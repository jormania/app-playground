// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { ScoreMark, paceOf, scoreLayout } from './ScoreMark'
import s from '../styles/editorial.module.css'

vi.mock('../app/look', () => ({ useLook: () => 'stage' }))
import { workProgress } from '../screens/ListenMode'

describe('the stage look’s drawing of a work', () => {
  it('reads a movement’s pace from its title', () => {
    expect(paceOf('Adagio molto')).toBe('slow')
    expect(paceOf('Allegro vivace')).toBe('fast')
    expect(paceOf('Finale')).toBe('build')
    expect(paceOf('Andante')).toBe('mid')
  })

  it('gives each movement room in proportion to its length, the same every time', () => {
    const a = scoreLayout('w1', [{ title: 'I', ms: 600000 }, { title: 'II', ms: 200000 }])
    const b = scoreLayout('w1', [{ title: 'I', ms: 600000 }, { title: 'II', ms: 200000 }])
    expect(a).toEqual(b)
    const firstWidth = a.starts[1] - a.starts[0]
    expect(firstWidth).toBeGreaterThan((320 - firstWidth) * 2)
    expect(a.bars.every((x) => x.h > 0 && x.h <= 1 && x.at >= 0 && x.at <= 1)).toBe(true)
  })

  it('shares the room equally while any length is unknown', () => {
    const l = scoreLayout('w2', [{ ms: 600000 }, { ms: null }, { ms: 100000 }])
    expect(Math.round(l.starts[1] - l.starts[0])).toBe(Math.round(l.starts[2] - l.starts[1]))
  })

  it('places the music across the whole work, or says nothing without the lengths', () => {
    expect(workProgress([100, 300], { index: 1, progressMs: 100 })).toBeCloseTo(0.5)
    expect(workProgress(undefined, { index: 0, progressMs: 5 })).toBeNull()
    expect(workProgress([100], null)).toBeNull()
  })

  it('knows which part each line belongs to, and where in it', () => {
    const l = scoreLayout('w3', [{ ms: 100 }, { ms: 100 }])
    expect(l.bars.filter((b) => b.part === 0).at(-1)?.t).toBe(1)
    expect(l.bars.filter((b) => b.part === 1)[0].t).toBe(0)
  })
})

describe('the drawing on screen (stage look)', () => {
  const parts = [{ title: 'Allegro', ms: 100 }, { title: 'Adagio', ms: 100 }, { title: 'Presto', ms: 100 }]

  it('colours each work of the week by its own state, with no playhead (26 December 2026)', () => {
    const { container } = render(<ScoreMark seed="p" parts={parts} states={['heard', 'skipped', 'heard']} />)
    const l = scoreLayout('p', parts)
    const rects = [...container.querySelectorAll('rect')]
    rects.forEach((r, i) => expect(r.getAttribute('class')).toBe(l.bars[i].part === 1 ? s.scoreSkipped : s.scoreOn))
    expect(container.querySelector('line')).toBeNull()
  })

  it('fills a work up to where the music is, and not the first line of the next movement', () => {
    const { container } = render(<ScoreMark seed="p" parts={parts} progress={1 / 3} />)
    const l = scoreLayout('p', parts)
    const rects = [...container.querySelectorAll('rect')]
    rects.forEach((r, i) => expect(r.getAttribute('class')).toBe(l.bars[i].part === 0 ? s.scoreOn : s.scoreOff))
  })
})
