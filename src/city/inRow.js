/** Bring the chosen one of a sideways row into sight, moving only the row. `scrollIntoView` moves the
 *  page as well, and undid the list's return to where you were. */
export function showInRow(row, chosen) {
  const it = row?.querySelector(chosen)
  if (!it) return
  const r = row.getBoundingClientRect(), i = it.getBoundingClientRect()
  if (i.left < r.left) row.scrollLeft -= r.left - i.left
  else if (i.right > r.right) row.scrollLeft += i.right - r.right
}
