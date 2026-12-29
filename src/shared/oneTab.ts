/** Two tabs with one app open would both send what is new, and Notion would have it twice. The second waits, and finds it sent. */
export async function oneTab(name: string, fn: () => Promise<void>): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.locks) await navigator.locks.request(name, fn)
  else await fn()
}
