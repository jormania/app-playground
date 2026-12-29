import type { Row } from './koboDb'

/** A small Calibre library, invented: the tables and columns of its metadata.db that the app reads. */
export const CALIBRE = (): Record<string, Row[]> => ({
  books: [
    { id: 1, title: 'Walden', uuid: 'u-walden', pubdate: '1854-08-09 00:00:00+00:00', timestamp: '2026-01-05 10:00:00+00:00', series_index: 1, path: 'Henry David Thoreau/Walden (1)' },
    { id: 2, title: 'The Odyssey: Translated into Prose', uuid: 'u-odyssey', pubdate: '0101-01-01 00:00:00+00:00', timestamp: '2026-02-05 10:00:00+00:00', series_index: 1, path: 'b' },
    { id: 3, title: 'Prologue', uuid: 'u-zero', pubdate: '2001-01-01 00:00:00+00:00', timestamp: '2026-03-05 10:00:00+00:00', series_index: 0, path: 'c' },
    { id: 4, title: 'Strength to Love', uuid: 'u-king', pubdate: '1963-01-01 00:00:00+00:00', timestamp: '2026-04-05 10:00:00+00:00', series_index: 1, path: 'd' },
  ],
  authors: [{ id: 1, name: 'Henry David Thoreau' }, { id: 2, name: 'Homer' }, { id: 3, name: 'Martin Luther King| Jr.' }, { id: 4, name: 'Unknown' }],
  books_authors_link: [{ id: 1, book: 1, author: 1 }, { id: 2, book: 2, author: 2 }, { id: 3, book: 3, author: 4 }, { id: 4, book: 4, author: 3 }],
  tags: [{ id: 1, name: 'Essays' }, { id: 2, name: 'Nature' }],
  books_tags_link: [{ id: 1, book: 1, tag: 2 }, { id: 2, book: 1, tag: 1 }],
  series: [{ id: 1, name: 'The Set' }],
  books_series_link: [{ id: 1, book: 3, series: 1 }],
  publishers: [{ id: 1, name: 'Ticknor' }],
  books_publishers_link: [{ id: 1, book: 1, publisher: 1 }],
  languages: [{ id: 1, lang_code: 'eng' }],
  books_languages_link: [{ id: 1, book: 1, lang_code: 1 }],
  identifiers: [{ id: 1, book: 1, type: 'isbn', val: '9780691096124' }],
  comments: [{ id: 1, book: 1, text: '<p>A pond, a hut &amp; two years.</p>' }],
})
