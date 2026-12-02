/**
 * How a jump on the page moves: smoothly, unless the listener has asked their device for less motion.
 * The stylesheet stills transitions under that setting; a scroll started from code needs telling.
 */
export function scrollMotion(): ScrollBehavior {
  try {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  } catch {
    return 'smooth'
  }
}
