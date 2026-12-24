// The Cabinet's renderer for the shared app marks. The artwork itself, and the
// reasoning behind it, live in src/shared/appMarks.js, which the front page
// (index.html) also draws from — so the two pages show the same marks.
//
// An app with no drawn mark still appears, automatically, with its
// monogram on the same ice.
import { hasMark, markMarkup, monogram } from '../../shared/appMarks'

export { hasMark }

/** The app's drawn mark, or its monogram where none has been drawn yet. */
export function AppMark({ app, className }) {
  const markup = markMarkup(app.file)
  if (markup) {
    // Static markup authored in appMarks.js — never registry text.
    return (
      <svg
        className={className}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        dangerouslySetInnerHTML={{ __html: markup }}
      />
    )
  }
  return <b className={className} data-monogram="" aria-hidden="true">{monogram(app.title)}</b>
}
