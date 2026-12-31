import type { Chapter, Library, Mine } from '../domain'
import { EMPTY } from '../domain'
import type { CalibreBook } from '../lib/calibre'
import type { KoboBook, KoboLibrary, KoboNote } from '../lib/kobo'
import { applyFile, dayOf, mergeReading, type Found } from '../lib/merge'
import { plainText } from '../lib/kobo'

/**
 * An example reader. The books are real, the reader isn't: what they marked is quoted from books out of copyright,
 * what they wrote beside it is made up. It moves: reading the Kobo again finds what they read since.
 */
const DAY = 86_400_000
/** How far each book was at four readings, in per cent; `-` before it was there, or after it left. */
type Steps = [number | '-', number | '-', number | '-', number | '-']
interface Row { t: string; a: string; tags: string; k: number; at: Steps; /** Days ago it was put on. */ in: number; year?: number; s?: [string, number]; pages?: number; mine?: Mine; ch?: [number, string][]; about?: string; lang?: string }
/** The example reader's collections on the Kobo. A book can be in two, and one or two were forgotten. */
const SHELVES: Record<string, string[]> = {
  'Always here': ['Essays', 'Letters from a Stoic', 'Poems', 'Meditations', 'The Pillow Book', 'Leaves of Grass', 'Walden'],
  'Long evenings': ['Lincoln in the Bardo', 'Moby-Dick', 'Middlemarch', 'War and Peace', 'The Brothers Karamazov', 'Crime and Punishment', 'Cloud Atlas', 'Noaptea de Sânziene', 'Jane Eyre', 'Wuthering Heights', 'Pride and Prejudice'],
  'Other worlds': ['Solaris', 'His Master’s Voice', 'The Time Machine', 'The War of the Worlds', 'Invisible Cities', 'Piranesi', 'Cloud Atlas', 'Alice’s Adventures in Wonderland', 'Dracula', 'Frankenstein', 'Inferno', 'Dune'],
  'Out of doors': ['Walden', 'The Voyage of the Beagle', 'On the Origin of Species', 'Treasure Island', 'Robinson Crusoe', 'Three Men in a Boat', 'The Odyssey', 'The Iliad'],
  'Short and good': ['Dubliners', 'Heart of Darkness', 'The Death of Ivan Ilyich', 'Metamorphosis', 'The Trial', 'Mrs Dalloway', 'To the Lighthouse', 'A Room of One’s Own', 'Candide', 'The Symposium', 'Hamlet', 'A Study in Scarlet', 'The Sign of the Four', 'The Adventures of Sherlock Holmes', 'The Remains of the Day', 'Flights'],
  'True stories': ['If This Is a Man', 'Sapiens', 'The Souls of Black Folk'],
  Manga: ['A Distant Neighborhood', 'The Walking Man', 'Solanin'],
}
const LONG_AGO: Steps = [100, 100, 100, 100]
const NOT_YET: Steps = [0, 0, 0, 0]

const ROWS: Row[] = [
  { t: 'Moby-Dick', a: 'Herman Melville', tags: 'Fiction, Sea stories, Adventure, Classics', k: 209, at: [31, 44, 52, 58], in: 210, year: 1851, about: 'A schoolmaster with nothing particular to interest him on shore signs on to a whaler whose captain is after one whale only.',
    ch: [[0.01, 'Loomings'], [0.03, 'The Spouter-Inn'], [0.09, 'Biographical'], [0.2, 'The Mast-Head'], [0.23, 'The Quarter-Deck'], [0.31, 'The Whiteness of the Whale'], [0.42, 'Moby Dick'], [0.44, 'The Affidavit'], [0.52, 'Stubb’s Supper'], [0.58, 'The Prairie'], [0.72, 'The Try-Works'], [0.88, 'The Symphony'], [0.93, 'The Chase']] },
  { t: 'Walden', a: 'Henry David Thoreau', tags: 'Essays, Nature, Philosophy', k: 114, at: [62, 100, 100, 100], in: 320, year: 1854, mine: { verdict: 'loved', note: 'He walks to his mother’s for dinner and still gets the main thing right.' }, about: 'Two years, two months and two days in a cabin he built himself, a mile from any neighbour.',
    ch: [[0.01, 'Economy'], [0.25, 'Where I Lived, and What I Lived For'], [0.31, 'Reading'], [0.35, 'Sounds'], [0.41, 'Solitude'], [0.45, 'Visitors'], [0.51, 'The Bean-Field'], [0.55, 'The Village'], [0.57, 'The Ponds'], [0.69, 'Higher Laws'], [0.86, 'The Pond in Winter'], [0.91, 'Spring'], [0.96, 'Conclusion']] },
  { t: 'A Room of One’s Own', a: 'Virginia Woolf', tags: 'Essays, Literary criticism, Feminism', k: 38, at: [0, 0, 24, 71], in: 45, year: 1929, about: 'Two lectures on women and fiction, by way of a lawn, a library and a lunch.', ch: [[0.01, 'One'], [0.21, 'Two'], [0.36, 'Three'], [0.51, 'Four'], [0.7, 'Five'], [0.83, 'Six']] },
  { t: 'Meditations', a: 'Marcus Aurelius', tags: 'Philosophy, Stoicism', k: 45, at: LONG_AGO, in: 900, mine: { verdict: 'loved', note: 'Kept on the Kobo to open anywhere.' }, ch: [[0.01, 'Book I'], [0.08, 'Book II'], [0.14, 'Book III'], [0.2, 'Book IV'], [0.3, 'Book V'], [0.4, 'Book VI'], [0.5, 'Book VII'], [0.6, 'Book VIII'], [0.7, 'Book IX'], [0.8, 'Book X'], [0.88, 'Book XI'], [0.94, 'Book XII']] },
  { t: 'Middlemarch', a: 'George Eliot', tags: 'Fiction, Literary, Classics', k: 316, at: LONG_AGO, in: 640, year: 1871, mine: { verdict: 'loved' }, ch: [[0.01, 'Miss Brooke'], [0.14, 'Old and Young'], [0.27, 'Waiting for Death'], [0.4, 'Three Love Problems'], [0.52, 'The Dead Hand'], [0.65, 'The Widow and the Wife'], [0.77, 'Two Temptations'], [0.88, 'Sunset and Sunrise'], [0.99, 'Finale']] },
  { t: 'Pride and Prejudice', a: 'Jane Austen', tags: 'Fiction, Romance, Humor, Classics', k: 122, at: LONG_AGO, in: 1100, year: 1813, mine: { verdict: 'liked' }, ch: [[0.01, 'Volume I'], [0.36, 'Volume II'], [0.64, 'Volume III']] },
  { t: 'Dubliners', a: 'James Joyce', tags: 'Short stories, Literary', k: 67, at: [100, 100, 100, 100], in: 480, year: 1914, mine: { verdict: 'liked' }, ch: [[0.01, 'The Sisters'], [0.06, 'An Encounter'], [0.11, 'Araby'], [0.15, 'Eveline'], [0.4, 'A Little Cloud'], [0.77, 'The Dead']] },
  { t: 'Heart of Darkness', a: 'Joseph Conrad', tags: 'Fiction, Literary', k: 38, at: LONG_AGO, in: 700, year: 1899, mine: { verdict: 'so-so' }, ch: [[0.01, 'I'], [0.42, 'II'], [0.7, 'III']] },
  { t: 'Three Men in a Boat', a: 'Jerome K. Jerome', tags: 'Fiction, Humor, Travel', k: 67, at: LONG_AGO, in: 520, year: 1889, mine: { verdict: 'loved' }, ch: [[0.01, 'Chapter I'], [0.72, 'Chapter XV'], [0.93, 'Chapter XIX']] },
  { t: 'The Souls of Black Folk', a: 'W. E. B. Du Bois', tags: 'Essays, History, Society', k: 70, at: LONG_AGO, in: 410, year: 1903, mine: { verdict: 'liked' }, ch: [[0.01, 'Of Our Spiritual Strivings'], [0.35, 'Of the Training of Black Men'], [0.95, 'Of the Sorrow Songs']] },
  { t: 'Alice’s Adventures in Wonderland', a: 'Lewis Carroll', tags: 'Fiction, Fantasy, Children’s literature', k: 27, at: LONG_AGO, in: 860, year: 1865, mine: { verdict: 'liked' }, ch: [[0.01, 'Down the Rabbit-Hole'], [0.5, 'A Mad Tea-Party'], [0.94, 'Alice’s Evidence']] },
  { t: 'Dracula', a: 'Bram Stoker', tags: 'Fiction, Horror, Gothic', k: 160, at: ['-', 0, 0, 6], in: 24, year: 1897, ch: [[0.01, 'Jonathan Harker’s Journal'], [0.15, 'Letters from Miss Mina Murray'], [0.5, 'Dr. Seward’s Diary'], [0.95, 'Mina Harker’s Journal']] },
  { t: 'Frankenstein', a: 'Mary Shelley', tags: 'Fiction, Gothic, Science fiction', k: 75, at: LONG_AGO, in: 760, year: 1818, mine: { verdict: 'liked' }, ch: [[0.01, 'Letters'], [0.1, 'Volume I'], [0.4, 'Volume II'], [0.68, 'Volume III']] },
  { t: 'The Time Machine', a: 'H. G. Wells', tags: 'Fiction, Science fiction', k: 32, at: NOT_YET, in: 380, year: 1895 },
  { t: 'The War of the Worlds', a: 'H. G. Wells', tags: 'Fiction, Science fiction', k: 60, at: NOT_YET, in: 380, year: 1898 },
  { t: 'Crime and Punishment', a: 'Fyodor Dostoevsky', tags: 'Fiction, Literary, Crime', k: 203, at: NOT_YET, in: 590, year: 2003 },
  { t: 'The Brothers Karamazov', a: 'Fyodor Dostoevsky', tags: 'Fiction, Literary, Philosophy', k: 350, at: [18, 18, 18, 18], in: 830, year: 2002 },
  { t: 'War and Peace', a: 'Leo Tolstoy', tags: 'Fiction, Historical fiction', k: 566, at: NOT_YET, in: 1000, year: 1869 },
  { t: 'The Death of Ivan Ilyich', a: 'Leo Tolstoy', tags: 'Fiction, Novella', k: 24, at: LONG_AGO, in: 560, year: 1886, mine: { verdict: 'loved' } },
  { t: 'Jane Eyre', a: 'Charlotte Brontë', tags: 'Fiction, Gothic, Romance', k: 183, at: NOT_YET, in: 300, year: 1847 },
  { t: 'Wuthering Heights', a: 'Emily Brontë', tags: 'Fiction, Gothic', k: 107, at: LONG_AGO, in: 940, year: 1847, mine: { verdict: 'so-so' } },
  { t: 'Treasure Island', a: 'Robert Louis Stevenson', tags: 'Fiction, Adventure, Sea stories', k: 66, at: NOT_YET, in: 120, year: 1883 },
  { t: 'A Study in Scarlet', a: 'Arthur Conan Doyle', tags: 'Fiction, Detective and mystery stories', k: 43, at: LONG_AGO, in: 450, year: 1887, s: ['Sherlock Holmes', 1], mine: { verdict: 'liked' } },
  { t: 'The Sign of the Four', a: 'Arthur Conan Doyle', tags: 'Fiction, Detective and mystery stories', k: 43, at: NOT_YET, in: 450, year: 1890, s: ['Sherlock Holmes', 2] },
  { t: 'The Adventures of Sherlock Holmes', a: 'Arthur Conan Doyle', tags: 'Short stories, Detective and mystery stories', k: 104, at: NOT_YET, in: 450, year: 1892, s: ['Sherlock Holmes', 3] },
  { t: 'The Trial', a: 'Franz Kafka', tags: 'Fiction, Literary', k: 84, at: LONG_AGO, in: 610, year: 1925, mine: { verdict: 'liked' } },
  { t: 'Metamorphosis', a: 'Franz Kafka', tags: 'Fiction, Novella', k: 22, at: LONG_AGO, in: 610, year: 1915 },
  { t: 'Mrs Dalloway', a: 'Virginia Woolf', tags: 'Fiction, Literary', k: 64, at: LONG_AGO, in: 330, year: 1925, mine: { verdict: 'loved' } },
  { t: 'To the Lighthouse', a: 'Virginia Woolf', tags: 'Fiction, Literary', k: 70, at: NOT_YET, in: 50, year: 1927, mine: { next: true } },
  { t: 'On the Origin of Species', a: 'Charles Darwin', tags: 'Science, Natural history, Evolution', k: 150, at: LONG_AGO, in: 720, year: 1859, mine: { verdict: 'liked' }, ch: [[0.02, 'Variation under Domestication'], [0.15, 'Struggle for Existence'], [0.95, 'Recapitulation and Conclusion']] },
  { t: 'The Voyage of the Beagle', a: 'Charles Darwin', tags: 'Travel, Natural history, Science', k: 206, at: NOT_YET, in: 260, year: 1839 },
  { t: 'Essays', a: 'Michel de Montaigne', tags: 'Essays, Philosophy', k: 480, at: [9, 11, 11, 12], in: 1200, ch: [[0.01, 'Book the First'], [0.42, 'Book the Second'], [0.74, 'Book the Third']] },
  { t: 'Letters from a Stoic', a: 'Seneca', tags: 'Philosophy, Letters', k: 90, at: NOT_YET, in: 640 },
  { t: 'The Odyssey', a: 'Homer', tags: 'Poetry, Epic poetry, Mythology', k: 117, at: LONG_AGO, in: 980, year: 2017, mine: { verdict: 'loved' } },
  { t: 'The Iliad', a: 'Homer', tags: 'Poetry, Epic poetry, Mythology', k: 152, at: NOT_YET, in: 200, year: 2023 },
  { t: 'The Symposium', a: 'Plato', tags: 'Philosophy, Dialogues', k: 25, at: NOT_YET, in: 700, year: 1999 },
  { t: 'The Pillow Book', a: 'Sei Shōnagon', tags: 'Memoir, Diaries, Japan', k: 92, at: [0, 0, 0, 0], in: 150, year: 2006 },
  { t: 'Inferno', a: 'Dante Alighieri', tags: 'Poetry', k: 44, at: NOT_YET, in: 870, year: 2002 },
  { t: 'Hamlet', a: 'William Shakespeare', tags: 'Drama, Plays, Tragedies', k: 32, at: LONG_AGO, in: 1050, year: 1603, mine: { verdict: 'liked' } },
  { t: 'Candide', a: 'Voltaire', tags: 'Fiction, Satire', k: 31, at: NOT_YET, in: 280, year: 1759 },
  { t: 'Robinson Crusoe', a: 'Daniel Defoe', tags: 'Fiction, Adventure', k: 121, at: [0, 0, '-', '-'], in: 900, year: 1719 },
  { t: 'Leaves of Grass', a: 'Walt Whitman', tags: 'Poetry', k: 121, at: NOT_YET, in: 340, year: 1855 },
  { t: 'Poems', a: 'Emily Dickinson', tags: 'Poetry', k: 34, at: [40, 40, 40, 40], in: 500 },
  { t: 'The Remains of the Day', a: 'Kazuo Ishiguro', tags: 'Fiction, Literary', k: 69, at: LONG_AGO, in: 1100, year: 1989, mine: { verdict: 'liked' } },
  { t: 'Flights', a: 'Olga Tokarczuk', tags: 'Fiction, Literary, Travel', k: 102, at: NOT_YET, in: 190, year: 2007 },
  { t: 'Dune', a: 'Frank Herbert', tags: 'Science fiction', k: 188, at: NOT_YET, in: 410, year: 1965 },
  { t: 'Invisible Cities', a: 'Italo Calvino', tags: 'Fiction, Literary, Travel', k: 33, at: LONG_AGO, in: 230, year: 1972, mine: { verdict: 'loved' } },
  { t: 'Solaris', a: 'Stanisław Lem', tags: 'Fiction, Science fiction', k: 66, at: LONG_AGO, in: 270, year: 1961, mine: { verdict: 'loved' } },
  { t: 'His Master’s Voice', a: 'Stanisław Lem', tags: 'Fiction, Science fiction, Philosophy', k: 78, at: NOT_YET, in: 60, year: 1968 },
  { t: 'If This Is a Man', a: 'Primo Levi', tags: 'Memoir, History', k: 60, at: LONG_AGO, in: 540, year: 1947, mine: { verdict: 'loved' } },
  { t: 'Noaptea de Sânziene', a: 'Mircea Eliade', tags: 'Roman, Literatura romana', k: 240, at: NOT_YET, in: 420, year: 1955, lang: 'ro' },
  { t: 'Cloud Atlas', a: 'David Mitchell', tags: 'Fiction, Science fiction, Historical fiction', k: 165, at: NOT_YET, in: 360, year: 2004 },
  { t: 'Piranesi', a: 'Susanna Clarke', tags: 'Fiction, Fantasy', k: 67, at: ['-', '-', 0, 0], in: 5, year: 2020 },
  { t: 'Sapiens', a: 'Yuval Noah Harari', tags: 'History, Anthropology', k: 140, at: LONG_AGO, in: 800, year: 2011, mine: { verdict: 'so-so' } },
  { t: 'Why We Sleep', a: 'Matthew Walker', tags: 'Science, Health, Psychology', k: 105, at: [22, 22, 22, 22], in: 470, year: 2017, mine: { status: 'dropped' } },
  { t: 'A Distant Neighborhood', a: 'Jirō Taniguchi', tags: 'Manga', k: 0, pages: 414, at: LONG_AGO, in: 390, year: 1998, mine: { verdict: 'loved' } },
  { t: 'The Walking Man', a: 'Jirō Taniguchi', tags: 'Manga', k: 0, pages: 238, at: NOT_YET, in: 90, year: 1992 },
  { t: 'Solanin', a: 'Inio Asano', tags: 'Manga', k: 0, pages: 432, at: [0, 35, 100, 100], in: 95, year: 2005 },
  { t: 'scan_0417 final', a: '', tags: '', k: 12, at: NOT_YET, in: 33 },
  { t: 'Lincoln in the Bardo', a: 'George Saunders', tags: 'Fiction, Literary, Historical', k: 66, at: LONG_AGO, in: 1000, year: 2017, mine: { verdict: 'loved' } },
]
/** Book, where in it (0 to 1), the passage, what the reader wrote, the reading it first shows in, days ago. */
const MARKED: [string, number, string, string, 0 | 1 | 2 | 3, number][] = [
  ['Moby-Dick', 0.012, 'Whenever I find myself growing grim about the mouth; whenever it is a damp, drizzly November in my soul; whenever I find myself involuntarily pausing before coffin warehouses, and bringing up the rear of every funeral I meet […] then, I account it high time to get to sea as soon as I can.', 'Try this with the tram.', 0, 190],
  ['Moby-Dick', 0.04, 'Better sleep with a sober cannibal than a drunken Christian.', '', 0, 188],
  ['Moby-Dick', 0.095, 'It is not down in any map; true places never are.', 'Print this and put it over the desk.', 0, 170],
  ['Moby-Dick', 0.584, 'I try all things; I achieve what I can.', 'The whole book’s method, in eight words.', 3, 1],
  ['Walden', 0.05, 'The mass of men lead lives of quiet desperation.', '', 0, 120],
  ['Walden', 0.27, 'I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived.', 'Everybody quotes the first half. The last clause is the one that hurts.', 0, 96],
  ['Walden', 0.29, 'Our life is frittered away by detail.', '', 0, 96],
  ['Walden', 0.34, 'How many a man has dated a new era in his life from the reading of a book!', 'Which ones were mine? Make the list.', 0, 90],
  ['A Room of One’s Own', 0.16, 'One cannot think well, love well, sleep well, if one has not dined well.', 'The prunes and custard page.', 2, 4],
  ['A Room of One’s Own', 0.64, 'Lock up your libraries if you like; but there is no gate, no lock, no bolt that you can set upon the freedom of my mind.', '', 3, 1],
  ['Meditations', 0.21, 'The universe is transformation: life is opinion.', '', 0, 620],
  ['Meditations', 0.3, 'In the morning when thou risest unwillingly, let this thought be present—I am rising to the work of a human being.', 'For Mondays.', 0, 610],
  ['Middlemarch', 0.24, 'If we had a keen vision and feeling of all ordinary human life, it would be like hearing the grass grow and the squirrel’s heart beat, and we should die of that roar which lies on the other side of silence.', 'Read it aloud to someone.', 0, 480],
  ['Middlemarch', 0.998, 'The growing good of the world is partly dependent on unhistoric acts; and that things are not so ill with you and me as they might have been, is half owing to the number who lived faithfully a hidden life, and rest in unvisited tombs.', 'Best last sentence of any novel.', 0, 430],
  ['Pride and Prejudice', 0.05, 'I could easily forgive his pride, if he had not mortified mine.', '', 0, 1000],
  ['Pride and Prejudice', 0.93, 'For what do we live, but to make sport for our neighbours, and laugh at them in our turn?', 'Mr Bennet, of course.', 0, 990],
  ['Dubliners', 0.995, 'His soul swooned slowly as he heard the snow falling faintly through the universe and faintly falling, like the descent of their last end, upon all the living and the dead.', '', 0, 365],
  ['Heart of Darkness', 0.35, 'We live, as we dream—alone.', '', 0, 650],
  ['Three Men in a Boat', 0.725, 'I like work: it fascinates me. I can sit and look at it for hours.', 'Status report.', 0, 500],
  ['The Souls of Black Folk', 0.42, 'I sit with Shakespeare and he winces not.', '', 0, 350],
  ['Alice’s Adventures in Wonderland', 0.95, '“Begin at the beginning,” the King said gravely, “and go on till you come to the end: then stop.”', 'Project plan.', 0, 840],
  ['On the Origin of Species', 0.998, 'From so simple a beginning endless forms most beautiful and most wonderful have been, and are being, evolved.', '', 0, 660],
  ['Frankenstein', 0.86, 'Beware; for I am fearless, and therefore powerful.', '', 0, 700],
]
/** A line on each of the others, for the page of the book. Two have none, as on anybody's Kobo. */
const ABOUT: Record<string, string> = {
  'Meditations': 'What a Roman emperor told himself in the evenings, on campaign, with no reader in mind.',
  'Middlemarch': 'A provincial town, two unhappy marriages, and what is left of great plans once life has had its way.',
  'Pride and Prejudice': 'Five daughters, no fortune, and a rich man who makes the worst possible first impression.',
  'Dubliners': 'Fifteen stories of one city, from childhood to a snowfall that covers everybody.',
  'Heart of Darkness': 'A steamer goes up the Congo to bring back an agent the company no longer understands.',
  'Three Men in a Boat': 'Three idle friends and a dog row up the Thames for their health, badly.',
  'The Souls of Black Folk': 'Fourteen essays on what it is to be Black in America a generation after slavery.',
  'Alice’s Adventures in Wonderland': 'A girl follows a rabbit down a hole, to a place where nobody lets logic rest.',
  'Dracula': 'Letters and diaries piece together what came ashore from a wrecked ship at Whitby.',
  'Frankenstein': 'A student makes a living creature, runs from it, and is followed for the rest of his life.',
  'The Time Machine': 'An inventor returns late to his own dinner and tells his guests about the year 802,701.',
  'The War of the Worlds': 'Cylinders fall on Surrey, and the greatest empire on earth learns what it is to be invaded.',
  'Crime and Punishment': 'A poor student kills a pawnbroker to prove a theory, and can’t live with the proof.',
  'The Brothers Karamazov': 'A father is murdered, and each of his sons has wished for it in his own way.',
  'War and Peace': 'Five families through Napoleon’s wars, from the drawing rooms to the retreat from Moscow.',
  'The Death of Ivan Ilyich': 'A judge who has lived as one should is dying, and nobody will say so.',
  'Jane Eyre': 'A governess with a will of her own, a master with a secret, and a laugh from the attic.',
  'Wuthering Heights': 'Two houses on the moors, and a love that ruins both for a generation.',
  'Treasure Island': 'A map in a dead man’s chest, a ship’s cook with one leg, and a boy who hears too much from an apple barrel.',
  'A Study in Scarlet': 'Watson looks for cheap lodgings and finds Sherlock Holmes, and a body with a word in blood above it.',
  'The Sign of the Four': 'A pearl a year in the post, a stolen treasure from Agra, and a chase down the Thames.',
  'The Adventures of Sherlock Holmes': 'Twelve cases, from a scandal in Bohemia to a league for red-headed men.',
  'The Trial': 'Josef K. is arrested one morning and never finds out for what.',
  'Metamorphosis': 'Gregor Samsa wakes up as an insect and worries that he will be late for work.',
  'Mrs Dalloway': 'One day in June, a party in the evening, and a man in the park for whom the war isn’t over.',
  'To the Lighthouse': 'A family means to row out to a lighthouse, and ten years pass before anyone does.',
  'On the Origin of Species': 'The long argument that made every living thing a cousin of every other.',
  'The Voyage of the Beagle': 'Five years around the world with a young naturalist who is seasick and curious about everything.',
  'Letters from a Stoic': 'An old statesman writes to a friend about time, crowds, grief and how to be ready to go.',
  'The Odyssey': 'Ten years after the war, one man is still trying to get home, and his house is full of suitors.',
  'The Iliad': 'A few weeks in the last year of a siege, and what one man’s anger costs everybody.',
  'The Symposium': 'After dinner the guests take turns to praise love, until Socrates and then a drunk upset the order.',
  'The Pillow Book': 'A lady at the Japanese court makes lists: elegant things, hateful things, things that quicken the heart.',
  'Inferno': 'Lost in a dark wood at midlife, a poet is led down through the nine circles of hell.',
  'Hamlet': 'A prince is told by his father’s ghost who murdered him, and puts off doing anything about it.',
  'Candide': 'A young man brought up to believe that all is for the best sees rather a lot of the world.',
  'Robinson Crusoe': 'Twenty-eight years on an island, told by a man who counts everything he has.',
  'Leaves of Grass': 'One long song of himself and everybody else, rewritten for the whole of a life.',
  'Poems': 'Short, sudden verses found in a drawer, on bees, death and the light on winter afternoons.',
  'The Remains of the Day': 'A butler drives across England to see a former housekeeper, and goes over his years of service on the way.',
  'Lincoln in the Bardo': 'A president visits his son’s crypt by night, and the dead of the cemetery all have something to say about it.',
  'Flights': 'Short pieces about people on the move, and about what is left of a body when it stops.',
  'Dune': 'A young heir is taken to a desert planet that everybody wants for its spice, and is betrayed there.',
  'Invisible Cities': 'Marco Polo describes fifty-five cities to Kublai Khan, who begins to suspect they are one.',
  'Solaris': 'A psychologist arrives at a station above a living ocean and is met by his dead wife.',
  'His Master’s Voice': 'Scientists in the desert try to read a message from the stars, and find mostly themselves.',
  'If This Is a Man': 'A chemist from Turin sets down his year in Auschwitz, exactly and without raising his voice.',
  'Noaptea de Sânziene': 'A man meets a woman in a wood near Bucharest on midsummer night, and waits twelve years for the next one.',
  'Cloud Atlas': 'Six lives over several centuries, each found and read by the next.',
  'Piranesi': 'He lives in a house of endless halls and statues, with tides in the lower rooms, and writes it all down.',
  'Sapiens': 'How one kind of ape came to run the planet, by believing the same stories.',
  'Why We Sleep': 'What happens to body and mind in the third of life we don’t remember, and what it costs to cut it short.',
  'A Distant Neighborhood': 'A businessman takes the wrong train, and wakes up at fourteen, months before his father left.',
  'Solanin': 'Two years out of college, a couple in Tokyo quits being sensible and goes back to the band.',
}
/** What Open Library would say of the newer ones, whose file has only the edition's year. Two it doesn't know. */
const WRITTEN: Record<string, number> = { 'A Distant Neighborhood': 1998, 'Cloud Atlas': 2004, Piranesi: 2020, Sapiens: 2011, Solanin: 2005, 'The Walking Man': 1992, Dracula: 1897, Dune: 1965, Flights: 2007, 'Lincoln in the Bardo': 2017, 'The Remains of the Day': 1989 }
/** When each of the four readings was, in days ago. */
const READ_AT = [41, 12, 4, 0]
/** What the example reader's Kobo shows at one of the four readings. */
export function demoKobo(step: 0 | 1 | 2 | 3, now: Date): KoboLibrary {
  const ago = (d: number) => dayOf(new Date(now.getTime() - d * DAY))
  const id = (r: Row) => `file:///mnt/onboard/${r.a || 'Unknown'}/${r.t}${r.pages ? '.cbz' : '.kepub.epub'}`
  const books = ROWS.flatMap((r, i): KoboBook[] => {
    const at = r.at[step]
    if (at === '-') return []
    // The day it got as far as it is: at a reading, or in a past worked out from when it was put on.
    const since = r.at.indexOf(at)
    const last = at === 0 ? undefined : since === 0 ? ago(Math.max(READ_AT[0] + 6, Math.round(r.in * 0.55) + (i % 9) * 7)) : ago(READ_AT[since] + (since === 3 ? 0 : 1))
    const chapters = (r.ch ?? []).map(([a, title], n) => ({ file: `c${n}.xhtml`, title, at: a }))
    const here = at > 0 && at < 100 ? chapters.filter((c) => c.at! <= at / 100).at(-1) : undefined
    return [{
      id: id(r), title: r.t, author: r.a, series: r.s?.[0], seriesNo: r.s?.[1], format: r.pages ? 'Comic' : 'EPUB', status: at === 100 ? 'finished' : at > 0 ? 'reading' : 'unread', percent: at, secsRead: Math.round(((r.k ? r.k * 1000 / 242 : r.pages! / 3.4) * 60 * at) / 100 * (0.88 + (i % 7) * 0.04)),
      bookmark: here?.file, added: ago(r.in), started: last && ago(r.in - Math.round(r.in * 0.2)), finished: at === 100 ? last : undefined, lastRead: last, shelves: Object.keys(SHELVES).filter((k) => SHELVES[k].includes(r.t)), chapters, about: r.about ? plainText(r.about) : ABOUT[r.t], language: r.lang ?? 'en',
    }]
  })
  const notes = MARKED.flatMap(([t, at, text, said, from, days], n): KoboNote[] => {
    const r = ROWS.find((x) => x.t === t)!
    const chapters = r.ch ?? []
    const i = Math.max(0, chapters.filter(([a]) => a <= at).length - 1)
    const [start, end] = [chapters[i]?.[0] ?? 0, chapters[i + 1]?.[0] ?? 1]
    return from > step ? [] : [{ id: `demo-${n}`, book: id(r), chapterId: `c${i}.xhtml`, text, said, on: ago(days), progress: (at - start) / (end - start) }]
  })
  return { books, notes }
}
/** What the example reader has in Calibre and never put on the Kobo. */
const ONLY_THERE: [string, string, string, number][] = [['The Wind in the Willows', 'Kenneth Grahame', 'Fiction, Children’s literature', 12], ['The Secret Garden', 'Frances Hodgson Burnett', 'Fiction, Children’s literature', 40], ['Journey to the Centre of the Earth', 'Jules Verne', 'Fiction, Adventure', 130]]
/** Their Calibre: everything on the Kobo but one stray scan, and a few that aren't on it. */
export const demoCalibre = (now: Date): CalibreBook[] => [
  ...ROWS.filter((r) => r.a).map((r) => ({ title: r.t, author: r.a, tags: r.tags.split(', '), year: r.year, ...(r.s ? { series: r.s[0], seriesNo: r.s[1] } : {}), in: r.in })),
  ...ONLY_THERE.map(([title, author, tags, ago]) => ({ title, author, tags: tags.split(', '), in: ago })),
].map(({ in: ago, ...b }, n) => ({ ...b, id: n + 1, uuid: `demo-${n}`, added: dayOf(new Date(now.getTime() - ago * DAY)) }))
export function demoFound(step: 0 | 1 | 2 | 3, now: Date): Found { return { device: 'Kobo Libra 2', kobo: demoKobo(step, now), calibre: [], starts: {} } }
/** What the books' own files would have said. */
export function demoOpened(lib: Library): Library {
  let out = lib
  for (const r of ROWS) {
    const b = out.books.find((x) => x.title === r.t && x.author === r.a)
    if (!b || b.bytes) continue
    const chapters: Chapter[] = (r.ch ?? []).map(([at, title], n) => ({ title, at, file: `c${n}.xhtml` }))
    out = applyFile(out, b.id, { subjects: r.tags.split(', ').filter(Boolean), year: r.year, words: r.k ? r.k * 1000 : undefined, begins: BEGINS[r.t], pages: r.pages, chapters }, 1, [])
  }
  return out
}
/** How a few of them begin, all long out of copyright. */
const BEGINS: Record<string, string> = {
  'Moby-Dick': 'Call me Ishmael. Some years ago—never mind how long precisely—having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.',
  'The Time Machine': 'The Time Traveller (for so it will be convenient to speak of him) was expounding a recondite matter to us.',
  'The War of the Worlds': 'No one would have believed in the last years of the nineteenth century that this world was being watched keenly and closely by intelligences greater than man’s and yet as mortal as his own; that as men busied themselves about their various concerns they were scrutinised and studied, perhaps almost as narrowly as a man with a microscope might scrutinise the transient creatures that swarm and multiply in a drop of water.',
  'Crime and Punishment': 'On an exceptionally hot evening early in July a young man came out of the garret in which he lodged in S. Place and walked slowly, as though in hesitation, towards K. bridge.',
  'Jane Eyre': 'There was no possibility of taking a walk that day. We had been wandering, indeed, in the leafless shrubbery an hour in the morning; but since dinner (Mrs. Reed, when there was no company, dined early) the cold winter wind had brought with it clouds so sombre, and a rain so penetrating, that further out-door exercise was now out of the question.',
  'The Sign of the Four': 'Sherlock Holmes took his bottle from the corner of the mantel-piece and his hypodermic syringe from its neat morocco case. With his long, white, nervous fingers he adjusted the delicate needle, and rolled back his left shirt-cuff.',
  'To the Lighthouse': '“Yes, of course, if it’s fine to-morrow,” said Mrs. Ramsay. “But you’ll have to be up with the lark,” she added.',
}
const WANTS: [string, string, string, number][] = [['The Summer Book', 'Tove Jansson', 'Recommended by a friend, for the summer', 20], ['The Cyberiad', 'Stanisław Lem', 'After Solaris', 48]]
/** What Open Library would say in the example, where it is never asked. */
const theirs = (author: string, ...of: [string, number][]) => ({ on: '', of: of.map(([title, year]) => ({ key: '', title, author, year })) })
export const DEMO_IDEAS: Record<string, { on: string; of: { key: string; title: string; author: string; year: number }[] }> = {
  'Virginia Woolf': theirs('Virginia Woolf', ['Orlando', 1928], ['The Waves', 1931], ['Jacob’s Room', 1922], ['Flush', 1933]),
  'Stanisław Lem': theirs('Stanisław Lem', ['The Cyberiad', 1965], ['The Invincible', 1964], ['The Futurological Congress', 1971], ['Fiasco', 1986]),
  'Italo Calvino': theirs('Italo Calvino', ['The Baron in the Trees', 1957], ['Cosmicomics', 1965], ['If on a Winter’s Night a Traveler', 1979]),
  'George Saunders': theirs('George Saunders', ['Tenth of December', 2013], ['CivilWarLand in Bad Decline', 1996], ['Liberation Day', 2022]),
  'Henry David Thoreau': theirs('Henry David Thoreau', ['The Maine Woods', 1864], ['Cape Cod', 1865]),
}
/** New since then, in the example. */
export const DEMO_FRESH: typeof DEMO_IDEAS = { 'George Saunders': theirs('George Saunders', ['Vigil', 2026]) }
/** What Open Library would say is like a book, in the example. */
const like = (...of: [string, string, number, string][]) => ({ on: '', of: of.map(([title, author, year, why]) => ({ key: '', title, author, year, why })) })
export const DEMO_ALIKE: Record<string, { on: string; of: { key: string; title: string; author: string; year: number; why: string }[] }> = {
  Solaris: like(['Roadside Picnic', 'Arkady Strugatsky', 1972, 'About extraterrestrial beings'], ['The Left Hand of Darkness', 'Ursula K. Le Guin', 1969, 'About life on other planets'], ['Rendezvous with Rama', 'Arthur C. Clarke', 1973, 'About extraterrestrial beings']),
  Walden: like(['Pilgrim at Tinker Creek', 'Annie Dillard', 1974, 'About natural history and solitude'], ['A Sand County Almanac', 'Aldo Leopold', 1949, 'About natural history'], ['The Living Mountain', 'Nan Shepherd', 1977, 'About natural history']),
  'Invisible Cities': like(['Labyrinths', 'Jorge Luis Borges', 1962, 'Also fantasy'], ['Einstein’s Dreams', 'Alan Lightman', 1992, 'Also fantasy']),
}
export function buildDemo(now: Date): Library {
  let lib = EMPTY
  for (const step of [0, 1, 2] as const) lib = demoOpened(mergeReading(lib, demoFound(step, now), new Date(now.getTime() - READ_AT[step] * DAY)).library)
  const mine = new Map(ROWS.map((r) => [`${r.t}|${r.a}`, r.mine]))
  const day = dayOf(now)
  return {
    ...lib,
    goal: { of: 'books', n: 15, on: now.toISOString() },
    wants: WANTS.map(([title, author, why, ago], n) => ({ id: `demo-want-${n}`, title, author, why, on: dayOf(new Date(now.getTime() - ago * DAY)) })),
    books: lib.books.map((b) => ({ ...b, mine: { ...mine.get(`${b.title}|${b.author}`) }, unsent: undefined, ...(b.author ? { asked: { on: day, key: '/works/demo', ...(WRITTEN[b.title] ? { year: WRITTEN[b.title] } : {}) } } : {}) })),
    notes: lib.notes.map((n) => ({ ...n, unsent: undefined, ...(/true places|unvisited tombs|live deliberately/.test(n.text) ? { star: true as const } : {}) })),
  }
}
