/**
 * Four prizes and the books that won them: a way into what is waiting on the Kobo, and into what isn't there yet.
 * Every one is held against the prizes' own lists, or two others where those can't be read, by scripts/check-prizes.mjs, which
 * also adds the new winners, once a month (.github/workflows/prizes.yml). Nothing asks for them at runtime.
 * The International Booker is counted from 2016, when it became a prize for one book; the Pulitzer had no winner in some years.
 */
export interface Winner { year: number; title: string; author: string; /** Another title it goes by, or the volume it is in. */ also?: string }
export interface Prize { id: string; name: string; of: Winner[] }
type Row = [year: number, title: string, author: string, also?: string]
const winners = (rows: Row[]): Winner[] => rows.map(([year, title, author, also]) => ({ year, title, author, ...(also ? { also } : {}) }))

export const PRIZES_READ_ON = '2026-12-31'
export const PRIZES: readonly Prize[] = [
  { id: 'booker', name: 'Booker Prize', of: winners([
    [1969, 'Something to Answer For', 'P. H. Newby'], [1970, 'The Elected Member', 'Bernice Rubens'], [1971, 'In a Free State', 'V. S. Naipaul'], [1972, 'G.', 'John Berger'],
    [1973, 'The Siege of Krishnapur', 'J. G. Farrell'], [1974, 'The Conservationist', 'Nadine Gordimer'], [1974, 'Holiday', 'Stanley Middleton'], [1975, 'Heat and Dust', 'Ruth Prawer Jhabvala'],
    [1976, 'Saville', 'David Storey'], [1977, 'Staying On', 'Paul Scott'], [1978, 'The Sea, the Sea', 'Iris Murdoch'], [1979, 'Offshore', 'Penelope Fitzgerald'],
    [1980, 'Rites of Passage', 'William Golding'], [1981, 'Midnight’s Children', 'Salman Rushdie'], [1982, 'Schindler’s Ark', 'Thomas Keneally', 'Schindler’s List'],
    [1983, 'Life & Times of Michael K', 'J. M. Coetzee'], [1984, 'Hotel du Lac', 'Anita Brookner'], [1985, 'The Bone People', 'Keri Hulme'], [1986, 'The Old Devils', 'Kingsley Amis'],
    [1987, 'Moon Tiger', 'Penelope Lively'], [1988, 'Oscar and Lucinda', 'Peter Carey'], [1989, 'The Remains of the Day', 'Kazuo Ishiguro'], [1990, 'Possession', 'A. S. Byatt'],
    [1991, 'The Famished Road', 'Ben Okri'], [1992, 'The English Patient', 'Michael Ondaatje'], [1992, 'Sacred Hunger', 'Barry Unsworth'], [1993, 'Paddy Clarke Ha Ha Ha', 'Roddy Doyle'],
    [1994, 'How Late It Was, How Late', 'James Kelman'], [1995, 'The Ghost Road', 'Pat Barker'], [1996, 'Last Orders', 'Graham Swift'], [1997, 'The God of Small Things', 'Arundhati Roy'],
    [1998, 'Amsterdam', 'Ian McEwan'], [1999, 'Disgrace', 'J. M. Coetzee'], [2000, 'The Blind Assassin', 'Margaret Atwood'], [2001, 'True History of the Kelly Gang', 'Peter Carey'],
    [2002, 'Life of Pi', 'Yann Martel'], [2003, 'Vernon God Little', 'DBC Pierre'], [2004, 'The Line of Beauty', 'Alan Hollinghurst'], [2005, 'The Sea', 'John Banville'],
    [2006, 'The Inheritance of Loss', 'Kiran Desai'], [2007, 'The Gathering', 'Anne Enright'], [2008, 'The White Tiger', 'Aravind Adiga'], [2009, 'Wolf Hall', 'Hilary Mantel'],
    [2010, 'The Finkler Question', 'Howard Jacobson'], [2011, 'The Sense of an Ending', 'Julian Barnes'], [2012, 'Bring Up the Bodies', 'Hilary Mantel'], [2013, 'The Luminaries', 'Eleanor Catton'],
    [2014, 'The Narrow Road to the Deep North', 'Richard Flanagan'], [2015, 'A Brief History of Seven Killings', 'Marlon James'], [2016, 'The Sellout', 'Paul Beatty'],
    [2017, 'Lincoln in the Bardo', 'George Saunders'], [2018, 'Milkman', 'Anna Burns'], [2019, 'The Testaments', 'Margaret Atwood'], [2019, 'Girl, Woman, Other', 'Bernardine Evaristo'],
    [2020, 'Shuggie Bain', 'Douglas Stuart'], [2021, 'The Promise', 'Damon Galgut'], [2022, 'The Seven Moons of Maali Almeida', 'Shehan Karunatilaka'], [2023, 'Prophet Song', 'Paul Lynch'],
    [2024, 'Orbital', 'Samantha Harvey'], [2025, 'Flesh', 'David Szalay'], [2026, 'The End of Everything', 'M. John Harrison'],
  ]) },
  { id: 'international', name: 'International Booker Prize', of: winners([
    [2016, 'The Vegetarian', 'Han Kang'], [2017, 'A Horse Walks into a Bar', 'David Grossman'], [2018, 'Flights', 'Olga Tokarczuk'], [2019, 'Celestial Bodies', 'Jokha Alharthi'],
    [2020, 'The Discomfort of Evening', 'Marieke Lucas Rijneveld'], [2021, 'At Night All Blood Is Black', 'David Diop'], [2022, 'Tomb of Sand', 'Geetanjali Shree'],
    [2023, 'Time Shelter', 'Georgi Gospodinov'], [2024, 'Kairos', 'Jenny Erpenbeck'], [2025, 'Heart Lamp', 'Banu Mushtaq'], [2026, 'Taiwan Travelogue', 'Yáng Shuāng-zǐ'],
  ]) },
  { id: 'pulitzer', name: 'Pulitzer Prize for Fiction', of: winners([
    [1918, 'His Family', 'Ernest Poole'], [1919, 'The Magnificent Ambersons', 'Booth Tarkington'], [1921, 'The Age of Innocence', 'Edith Wharton'], [1922, 'Alice Adams', 'Booth Tarkington'],
    [1923, 'One of Ours', 'Willa Cather'], [1924, 'The Able McLaughlins', 'Margaret Wilson'], [1925, 'So Big', 'Edna Ferber'], [1926, 'Arrowsmith', 'Sinclair Lewis'],
    [1927, 'Early Autumn', 'Louis Bromfield'], [1928, 'The Bridge of San Luis Rey', 'Thornton Wilder'], [1929, 'Scarlet Sister Mary', 'Julia Peterkin'], [1930, 'Laughing Boy', 'Oliver La Farge'],
    [1931, 'Years of Grace', 'Margaret Ayer Barnes'], [1932, 'The Good Earth', 'Pearl S. Buck'], [1933, 'The Store', 'T. S. Stribling'], [1934, 'Lamb in His Bosom', 'Caroline Miller'],
    [1935, 'Now in November', 'Josephine Winslow Johnson'], [1936, 'Honey in the Horn', 'Harold L. Davis'], [1937, 'Gone with the Wind', 'Margaret Mitchell'],
    [1938, 'The Late George Apley', 'John Phillips Marquand'], [1939, 'The Yearling', 'Marjorie Kinnan Rawlings'], [1940, 'The Grapes of Wrath', 'John Steinbeck'],
    [1942, 'In This Our Life', 'Ellen Glasgow'], [1943, 'Dragon’s Teeth', 'Upton Sinclair'], [1944, 'Journey in the Dark', 'Martin Flavin'], [1945, 'A Bell for Adano', 'John Hersey'],
    [1947, 'All the King’s Men', 'Robert Penn Warren'], [1948, 'Tales of the South Pacific', 'James A. Michener'], [1949, 'Guard of Honor', 'James Gould Cozzens'],
    [1950, 'The Way West', 'A. B. Guthrie'], [1951, 'The Town', 'Conrad Richter'], [1952, 'The Caine Mutiny', 'Herman Wouk'], [1953, 'The Old Man and the Sea', 'Ernest Hemingway'],
    [1955, 'A Fable', 'William Faulkner'], [1956, 'Andersonville', 'MacKinlay Kantor'], [1958, 'A Death in the Family', 'James Agee'], [1959, 'The Travels of Jaimie McPheeters', 'Robert Lewis Taylor'],
    [1960, 'Advise and Consent', 'Allen Drury'], [1961, 'To Kill a Mockingbird', 'Harper Lee'], [1962, 'The Edge of Sadness', 'Edwin O’Connor'], [1963, 'The Reivers', 'William Faulkner'],
    [1965, 'The Keepers of the House', 'Shirley Ann Grau'], [1966, 'The Collected Stories', 'Katherine Anne Porter'], [1967, 'The Fixer', 'Bernard Malamud'],
    [1968, 'The Confessions of Nat Turner', 'William Styron'], [1969, 'House Made of Dawn', 'N. Scott Momaday'], [1970, 'Collected Stories', 'Jean Stafford'],
    [1972, 'Angle of Repose', 'Wallace Stegner'], [1973, 'The Optimist’s Daughter', 'Eudora Welty'], [1975, 'The Killer Angels', 'Michael Shaara'], [1976, 'Humboldt’s Gift', 'Saul Bellow'],
    [1978, 'Elbow Room', 'James Alan McPherson'], [1979, 'The Stories of John Cheever', 'John Cheever'], [1980, 'The Executioner’s Song', 'Norman Mailer'],
    [1981, 'A Confederacy of Dunces', 'John Kennedy Toole'], [1982, 'Rabbit Is Rich', 'John Updike'], [1983, 'The Color Purple', 'Alice Walker'], [1984, 'Ironweed', 'William Kennedy'],
    [1985, 'Foreign Affairs', 'Alison Lurie'], [1986, 'Lonesome Dove', 'Larry McMurtry'], [1987, 'A Summons to Memphis', 'Peter Taylor'], [1988, 'Beloved', 'Toni Morrison'],
    [1989, 'Breathing Lessons', 'Anne Tyler'], [1990, 'The Mambo Kings Play Songs of Love', 'Oscar Hijuelos'], [1991, 'Rabbit at Rest', 'John Updike'], [1992, 'A Thousand Acres', 'Jane Smiley'],
    [1993, 'A Good Scent from a Strange Mountain', 'Robert Olen Butler'], [1994, 'The Shipping News', 'E. Annie Proulx'], [1995, 'The Stone Diaries', 'Carol Shields'],
    [1996, 'Independence Day', 'Richard Ford', 'The Bascombe Novels'], [1997, 'Martin Dressler', 'Steven Millhauser'], [1998, 'American Pastoral', 'Philip Roth'], [1999, 'The Hours', 'Michael Cunningham'],
    [2000, 'Interpreter of Maladies', 'Jhumpa Lahiri'], [2001, 'The Amazing Adventures of Kavalier and Clay', 'Michael Chabon'], [2002, 'Empire Falls', 'Richard Russo'],
    [2003, 'Middlesex', 'Jeffrey Eugenides'], [2004, 'The Known World', 'Edward P. Jones'], [2005, 'Gilead', 'Marilynne Robinson'], [2006, 'March', 'Geraldine Brooks'],
    [2007, 'The Road', 'Cormac McCarthy'], [2008, 'The Brief Wondrous Life of Oscar Wao', 'Junot Díaz'], [2009, 'Olive Kitteridge', 'Elizabeth Strout'], [2010, 'Tinkers', 'Paul Harding'],
    [2011, 'A Visit from the Goon Squad', 'Jennifer Egan'], [2013, 'The Orphan Master’s Son', 'Adam Johnson'], [2014, 'The Goldfinch', 'Donna Tartt'],
    [2015, 'All the Light We Cannot See', 'Anthony Doerr'], [2016, 'The Sympathizer', 'Viet Thanh Nguyen'], [2017, 'The Underground Railroad', 'Colson Whitehead'], [2018, 'Less', 'Andrew Sean Greer'],
    [2019, 'The Overstory', 'Richard Powers'], [2020, 'The Nickel Boys', 'Colson Whitehead'], [2021, 'The Night Watchman', 'Louise Erdrich'], [2022, 'The Netanyahus', 'Joshua Cohen'],
    [2023, 'Demon Copperhead', 'Barbara Kingsolver'], [2023, 'Trust', 'Hernan Diaz'], [2024, 'Night Watch', 'Jayne Anne Phillips'], [2025, 'James', 'Percival Everett'],
    [2026, 'Angel Down', 'Daniel Kraus'],
  ]) },
  { id: 'hugo', name: 'Hugo Award for Best Novel', of: winners([
    [1953, 'The Demolished Man', 'Alfred Bester'], [1955, 'They’d Rather Be Right', 'Mark Clifton, Frank Riley', 'The Forever Machine'], [1956, 'Double Star', 'Robert A. Heinlein'],
    [1958, 'The Big Time', 'Fritz Leiber'], [1959, 'A Case of Conscience', 'James Blish'], [1960, 'Starship Troopers', 'Robert A. Heinlein'], [1961, 'A Canticle for Leibowitz', 'Walter M. Miller'],
    [1962, 'Stranger in a Strange Land', 'Robert A. Heinlein'], [1963, 'The Man in the High Castle', 'Philip K. Dick'], [1964, 'Way Station', 'Clifford D. Simak', 'Here Gather the Stars'],
    [1965, 'The Wanderer', 'Fritz Leiber'], [1966, 'Dune', 'Frank Herbert'], [1966, 'This Immortal', 'Roger Zelazny', '…And Call Me Conrad'],
    [1967, 'The Moon Is a Harsh Mistress', 'Robert A. Heinlein'], [1968, 'Lord of Light', 'Roger Zelazny'], [1969, 'Stand on Zanzibar', 'John Brunner'],
    [1970, 'The Left Hand of Darkness', 'Ursula K. Le Guin'], [1971, 'Ringworld', 'Larry Niven'], [1972, 'To Your Scattered Bodies Go', 'Philip José Farmer'],
    [1973, 'The Gods Themselves', 'Isaac Asimov'], [1974, 'Rendezvous with Rama', 'Arthur C. Clarke'], [1975, 'The Dispossessed', 'Ursula K. Le Guin'], [1976, 'The Forever War', 'Joe Haldeman'],
    [1977, 'Where Late the Sweet Birds Sang', 'Kate Wilhelm'], [1978, 'Gateway', 'Frederik Pohl'], [1979, 'Dreamsnake', 'Vonda N. McIntyre'], [1980, 'The Fountains of Paradise', 'Arthur C. Clarke'],
    [1981, 'The Snow Queen', 'Joan D. Vinge'], [1982, 'Downbelow Station', 'C. J. Cherryh'], [1983, 'Foundation’s Edge', 'Isaac Asimov'], [1984, 'Startide Rising', 'David Brin'],
    [1985, 'Neuromancer', 'William Gibson'], [1986, 'Ender’s Game', 'Orson Scott Card'], [1987, 'Speaker for the Dead', 'Orson Scott Card'], [1988, 'The Uplift War', 'David Brin'],
    [1989, 'Cyteen', 'C. J. Cherryh'], [1990, 'Hyperion', 'Dan Simmons'], [1991, 'The Vor Game', 'Lois McMaster Bujold'], [1992, 'Barrayar', 'Lois McMaster Bujold'],
    [1993, 'A Fire Upon the Deep', 'Vernor Vinge'], [1993, 'Doomsday Book', 'Connie Willis'], [1994, 'Green Mars', 'Kim Stanley Robinson'], [1995, 'Mirror Dance', 'Lois McMaster Bujold'],
    [1996, 'The Diamond Age', 'Neal Stephenson'], [1997, 'Blue Mars', 'Kim Stanley Robinson'], [1998, 'Forever Peace', 'Joe Haldeman'], [1999, 'To Say Nothing of the Dog', 'Connie Willis'],
    [2000, 'A Deepness in the Sky', 'Vernor Vinge'], [2001, 'Harry Potter and the Goblet of Fire', 'J. K. Rowling'], [2002, 'American Gods', 'Neil Gaiman'], [2003, 'Hominids', 'Robert J. Sawyer'],
    [2004, 'Paladin of Souls', 'Lois McMaster Bujold'], [2005, 'Jonathan Strange & Mr Norrell', 'Susanna Clarke'], [2006, 'Spin', 'Robert Charles Wilson'], [2007, 'Rainbows End', 'Vernor Vinge'],
    [2008, 'The Yiddish Policemen’s Union', 'Michael Chabon'], [2009, 'The Graveyard Book', 'Neil Gaiman'], [2010, 'The Windup Girl', 'Paolo Bacigalupi'],
    [2010, 'The City & the City', 'China Miéville'], [2011, 'Blackout/All Clear', 'Connie Willis'], [2012, 'Among Others', 'Jo Walton'], [2013, 'Redshirts', 'John Scalzi'],
    [2014, 'Ancillary Justice', 'Ann Leckie'], [2015, 'The Three-Body Problem', 'Cixin Liu'], [2016, 'The Fifth Season', 'N. K. Jemisin'], [2017, 'The Obelisk Gate', 'N. K. Jemisin'],
    [2018, 'The Stone Sky', 'N. K. Jemisin'], [2019, 'The Calculating Stars', 'Mary Robinette Kowal'], [2020, 'A Memory Called Empire', 'Arkady Martine'], [2021, 'Network Effect', 'Martha Wells'],
    [2022, 'A Desolation Called Peace', 'Arkady Martine'], [2023, 'Nettle & Bone', 'T. Kingfisher'], [2024, 'Some Desperate Glory', 'Emily Tesh'], [2025, 'The Tainted Cup', 'Robert Jackson Bennett'],
    [2026, 'The Everlasting', 'Alix E. Harrow'],
  ]) },
]
