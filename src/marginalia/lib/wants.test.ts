import { describe, expect, it } from 'vitest'
import { whyRecent } from '../components/Ideas'
import { inYourWords } from './wants'

describe('why a book is on the list', () => {
  it('tells what a button wrote from what you wrote', () => {
    expect([whyRecent({ key: '', title: 'A', author: 'B', year: 2026 }), 'It’s like Emma', 'Won the Booker Prize, 2005', 'Won the Hugo (1966) and the Nebula (1965)'].filter(inYourWords)).toEqual([])
    expect(['A friend said so', 'Won me over in the shop', 'It’s liked by everyone'].filter(inYourWords)).toHaveLength(3)
  })
})
