import { foldText } from '../../shared/text'

/**
 * When some much-read authors were writing: from a first book to a last. Used only for the period a book belongs
 * to (lib/kinds.ts), so a few years either way don't matter, and nothing here is shown as a date. For the ancients
 * it is a rough century.
 *
 * By surname, or by the one name they go by. Where a surname is shared, the entry has the first name too.
 */
const TIMES: Record<string, [number, number]> = {
  // Antiquity and the Middle Ages
  homer: [-750, -700], hesiod: [-700, -650], sappho: [-610, -570], aesop: [-600, -560], aeschylus: [-499, -456], sophocles: [-468, -406], euripides: [-455, -406], aristophanes: [-427, -386], herodotus: [-440, -425], thucydides: [-431, -400],
  plato: [-399, -347], aristotle: [-367, -322], epicurus: [-307, -270], 'sun tzu': [-500, -400], 'lao tzu': [-500, -300], laozi: [-500, -300], confucius: [-520, -479], zhuangzi: [-340, -290], 'chuang tzu': [-340, -290], cicero: [-81, -43], lucretius: [-60, -55], virgil: [-42, -19], horace: [-35, -8], ovid: [-16, 17], livy: [-27, 17],
  seneca: [35, 65], epictetus: [100, 135], 'marcus aurelius': [161, 180], plutarch: [80, 120], tacitus: [98, 117], suetonius: [110, 125], apuleius: [150, 180], augustine: [386, 430], boethius: [510, 524],
  'murasaki shikibu': [1000, 1015], 'sei shonagon': [990, 1005], 'omar khayyam': [1070, 1130], rumi: [1240, 1273], dogen: [1231, 1253], 'dante alighieri': [1292, 1321], dante: [1292, 1321], boccaccio: [1335, 1374], chaucer: [1368, 1400], petrarch: [1330, 1374], 'meister eckhart': [1294, 1328], kenko: [1329, 1332],
  // 1500–1799
  machiavelli: [1503, 1527], erasmus: [1500, 1536], 'thomas more': [1510, 1534], rabelais: [1532, 1553], montaigne: [1572, 1592], cervantes: [1585, 1616], shakespeare: [1590, 1613], marlowe: [1587, 1593], 'francis bacon': [1597, 1626], 'john donne': [1601, 1631], milton: [1629, 1674], hobbes: [1629, 1679], descartes: [1637, 1650], pascal: [1640, 1662], moliere: [1655, 1673], spinoza: [1663, 1677], basho: [1672, 1694], locke: [1689, 1704],
  defoe: [1697, 1731], swift: [1704, 1745], pope: [1709, 1744], voltaire: [1718, 1778], montesquieu: [1721, 1755], hume: [1739, 1776], fielding: [1741, 1754], diderot: [1746, 1784], rousseau: [1750, 1778], 'samuel johnson': [1744, 1781], sterne: [1759, 1768], 'adam smith': [1759, 1790], kant: [1755, 1798], gibbon: [1776, 1794], laclos: [1782, 1782], casanova: [1789, 1798], wollstonecraft: [1787, 1797],
  // 19th century
  austen: [1811, 1818], 'mary shelley': [1818, 1837], stendhal: [1822, 1842], balzac: [1829, 1850], pushkin: [1820, 1837], gogol: [1831, 1852], 'edgar allan poe': [1827, 1849], poe: [1827, 1849], hawthorne: [1828, 1864], emerson: [1836, 1876], thoreau: [1849, 1865], dickens: [1836, 1870], thackeray: [1844, 1863], 'charlotte bronte': [1846, 1857], 'emily bronte': [1846, 1848], 'anne bronte': [1846, 1849], 'alexandre dumas': [1829, 1870], dumas: [1829, 1870], 'victor hugo': [1822, 1885], hugo: [1822, 1885],
  melville: [1846, 1891], whitman: [1855, 1892], 'emily dickinson': [1850, 1886], dickinson: [1850, 1886], flaubert: [1856, 1880], baudelaire: [1857, 1867], rimbaud: [1870, 1875], turgenev: [1852, 1883], dostoevsky: [1846, 1881], dostoyevsky: [1846, 1881], dostoievski: [1846, 1881], 'george eliot': [1857, 1880], trollope: [1847, 1884], gaskell: [1848, 1866], 'wilkie collins': [1852, 1889], 'lewis carroll': [1865, 1893], 'jules verne': [1863, 1899], verne: [1863, 1899], zola: [1867, 1899],
  maupassant: [1880, 1890], 'mark twain': [1867, 1899], twain: [1867, 1899], 'robert louis stevenson': [1878, 1894], stevenson: [1878, 1894], 'oscar wilde': [1888, 1898], wilde: [1888, 1898], ibsen: [1866, 1899], kierkegaard: [1843, 1855], schopenhauer: [1818, 1851], hegel: [1807, 1831], nietzsche: [1872, 1888], 'karl marx': [1848, 1883], darwin: [1839, 1881], tocqueville: [1835, 1856], eminescu: [1866, 1889], creanga: [1875, 1889], caragiale: [1879, 1899], goncharov: [1847, 1869], lermontov: [1837, 1841], leopardi: [1824, 1837],
  // Across 1900: the year of the book decides, where it is known
  tolstoy: [1852, 1910], chekhov: [1884, 1904], goethe: [1774, 1832], 'henry james': [1871, 1910], 'thomas hardy': [1871, 1928], conrad: [1895, 1923], kipling: [1886, 1936], 'arthur conan doyle': [1887, 1927], 'h g wells': [1895, 1945], 'william james': [1890, 1910], hamsun: [1890, 1936], gide: [1891, 1945], yeats: [1889, 1939], 'natsume soseki': [1905, 1916], strindberg: [1879, 1912], 'edith wharton': [1897, 1937], 'jerome k jerome': [1885, 1926],
  // 1900–1945
  'jack london': [1900, 1916], miyazawa: [1921, 1933], 'g k chesterton': [1900, 1936], chesterton: [1900, 1936], proust: [1913, 1927], kafka: [1908, 1924], joyce: [1907, 1939], woolf: [1915, 1941], 'd h lawrence': [1911, 1930], 'e m forster': [1905, 1924], rilke: [1902, 1926], 'katherine mansfield': [1911, 1923], 'f scott fitzgerald': [1920, 1940], fitzgerald: [1920, 1940], 'italo svevo': [1892, 1928], svevo: [1923, 1928], 'robert musil': [1906, 1942], musil: [1906, 1942], 'walter benjamin': [1920, 1940], 'joseph roth': [1923, 1939], 'stefan zweig': [1901, 1942], zweig: [1901, 1942], pessoa: [1912, 1935], lovecraft: [1917, 1937], 'antoine de saint-exupery': [1926, 1944],
  bulgakov: [1922, 1940], 'simone weil': [1932, 1943], akutagawa: [1915, 1927], 'robert walser': [1904, 1933], 'jaroslav hasek': [1911, 1923], hasek: [1911, 1923], 'karel capek': [1918, 1938], capek: [1918, 1938], bacovia: [1916, 1945], blecher: [1934, 1938], 'mateiu caragiale': [1921, 1936], 'liviu rebreanu': [1912, 1940], rebreanu: [1912, 1940], 'camil petrescu': [1923, 1945], 'mihail sebastian': [1927, 1945], sebastian: [1927, 1945],
  // Across 1945
  freud: [1895, 1939], jung: [1912, 1961], hesse: [1904, 1943], 'thomas mann': [1901, 1954], 'bertrand russell': [1903, 1967], wittgenstein: [1921, 1951], heidegger: [1927, 1969], sartre: [1936, 1972], 'simone de beauvoir': [1943, 1981], 'george orwell': [1933, 1949], orwell: [1933, 1949], hemingway: [1923, 1961], faulkner: [1926, 1962], steinbeck: [1929, 1962], 'aldous huxley': [1916, 1962], 'j r r tolkien': [1937, 1973], 'c s lewis': [1933, 1963], borges: [1923, 1985], nabokov: [1926, 1974], 'agatha christie': [1920, 1973], 'evelyn waugh': [1928, 1961], 'graham greene': [1929, 1988], simenon: [1931, 1972], 'samuel beckett': [1929, 1986], 'mircea eliade': [1930, 1984], cioran: [1934, 1987], ionesco: [1931, 1986], tanizaki: [1910, 1962], kawabata: [1925, 1968], 'osamu dazai': [1933, 1948], 'p g wodehouse': [1902, 1974], 'pablo neruda': [1923, 1973], celine: [1932, 1961], 'raymond chandler': [1939, 1958],
  // 1946–1999
  camus: [1942, 1960], 'hannah arendt': [1951, 1975], salinger: [1951, 1965], 'ray bradbury': [1947, 1999], asimov: [1950, 1992], 'arthur c clarke': [1951, 1997], 'philip k dick': [1955, 1981], 'frank herbert': [1965, 1985], 'stanislaw lem': [1951, 1987], lem: [1951, 1987], 'italo calvino': [1947, 1985], calvino: [1947, 1985], 'primo levi': [1947, 1987], perec: [1965, 1982], 'yukio mishima': [1948, 1970], mishima: [1948, 1970], 'julio cortazar': [1951, 1984], cortazar: [1951, 1984], 'juan rulfo': [1953, 1955], 'paul celan': [1948, 1970], 'sylvia plath': [1960, 1963], 'kobo abe': [1951, 1991], bukowski: [1960, 1994], 'thomas bernhard': [1963, 1989], 'douglas adams': [1979, 1992], 'roald dahl': [1946, 1990], 'james baldwin': [1953, 1985], 'flannery o’connor': [1952, 1964], 'marguerite yourcenar': [1951, 1987], 'nichita stanescu': [1960, 1982], 'marin preda': [1948, 1980], 'truman capote': [1948, 1987], 'vasily grossman': [1946, 1960], 'viktor frankl': [1946, 1997],
}
const key = (s: string) => foldText(s).replace(/['’]/g, '’').replace(/\./g, ' ').replace(/[^\p{L}\p{N}’ -]/gu, ' ').replace(/\s+/g, ' ').trim()
const KNOWN = new Map(Object.entries(TIMES).map(([k, v]) => [key(k), v]))
/** Surnames several writers share: only the full name will do. */
const SHARED = new Set(['smith', 'pope', 'sebastian', 'locke', 'swift', 'fielding', 'roth', 'mann', 'more', 'bacon'])

/** The first author's working years, or null. Takes "First Last" and "Last, First". */
export function authorTimes(author: string): [number, number] | null {
  const [a = '', b = ''] = author.split(/\s*(?:[&;]|\band\b|, )\s*/)
  const [one, two] = [key(a), key(b)]
  // "Dostoevsky, Fyodor": a single word before the comma is a surname.
  const names = [one, ...(two && !one.includes(' ') ? [`${two} ${one}`] : [])]
  for (const n of names) {
    const known = KNOWN.get(n)
    if (known) return SHARED.has(n) ? null : known
  }
  const words = names.at(-1)!.split(' ')
  if (words.length < 2) return null
  const last = words.at(-1)!
  // With initials in between ("Jorge Luis Borges", "H. P. Lovecraft"), the surname; never for one that is shared.
  const whole = KNOWN.get(last)
  if (!whole || SHARED.has(last)) return null
  return WHOLE_FIRST[last] && !WHOLE_FIRST[last].test(names.at(-1)!) ? null : whole
}
/** Surnames common enough that the first name has to fit as well. */
const WHOLE_FIRST: Record<string, RegExp> = {
  austen: /jane/, dickens: /charles/, milton: /john/, dumas: /alexandre/, hugo: /victor/, twain: /mark/, stevenson: /robert/, wilde: /oscar/, joyce: /james/, woolf: /virginia/, fitzgerald: /scott/, orwell: /george/, dickinson: /emily/, emerson: /ralph/, poe: /edgar/, whitman: /walt/, melville: /herman/, caragiale: /^(i|ion)/, conrad: /joseph/, faulkner: /william/, jung: /^c|carl/, freud: /sigmund/, darwin: /charles/, hobbes: /thomas/, hume: /david/, marlowe: /christopher/, musil: /robert/, lem: /stanis/, levi: /primo/, seneca: /./,
}
