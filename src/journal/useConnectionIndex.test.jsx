// @vitest-environment happy-dom
import { test, expect } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useConnectionIndex } from './useConnectionIndex.js'

const make = (n) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, date: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`, title: `swift ${i}`, entry: 'swift chimney courtyard', tags: [], people: [] }))

test('a journal within the limit is indexed during render', () => {
  const entries = make(5)
  const { result } = renderHook(() => useConnectionIndex(entries, { syncLimit: 10 }))
  expect(result.current.n).toBe(5)
})

test('a longer one is indexed after first paint, and never answers with an older list', async () => {
  const first = make(12)
  const { result, rerender } = renderHook(({ e }) => useConnectionIndex(e, { syncLimit: 10 }), { initialProps: { e: first } })
  expect(result.current).toBeNull()
  await waitFor(() => expect(result.current?.n).toBe(12))
  const second = make(14)
  rerender({ e: second })
  expect(result.current).toBeNull()
  await waitFor(() => expect(result.current?.n).toBe(14))
})
