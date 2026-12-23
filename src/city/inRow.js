/** Bring the chosen one of a sideways row into sight, moving only the row. `scrollIntoView` moves the
 *  page as well, and undid the list's return to where you were. */
export function showInRow(row, chosen) {
  const it = row?.querySelector(chosen)
  if (!it) return
  const r = row.getBoundingClientRect(), i = it.getBoundingClientRect()
  // Short of the edge by the page's margin, so the next one is seen to be there.
  if (i.left < r.left + 16) row.scrollLeft -= r.left + 16 - i.left
  else if (i.right > r.right - 16) row.scrollLeft += i.right - r.right + 16
}
