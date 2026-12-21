// Headroom for the phone toolbar (search · Plan · More): it slides out of the
// way while you scroll down into a day and slides back as soon as you scroll
// up, or reach the top. One pure decision so it can be tested without a page.
//
//   y          — the page's scroll position now
//   lastY      — the position at the previous decision
//   naturalTop — where the toolbar sits in the page; above it, it is simply in
//                its own place and never hidden
//   hidden     — the current state
//   pinned     — the bar is in use (focus inside it, or a search typed): stays
//
// A few pixels of jitter (`slack`) change nothing, so a resting finger or a
// momentum tail does not make the bar flicker.
export function nextBarHidden({ y, lastY, naturalTop, hidden, pinned, slack = 6 }) {
  if (pinned) return false
  if (y <= naturalTop) return false
  const dy = y - lastY
  if (dy > slack) return true
  if (dy < -slack) return false
  return hidden
}
