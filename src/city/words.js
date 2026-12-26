/** What the shared pieces say. Marquee and Wanderlist are in English; Radar-B passes its language. */
const EN = {
  nav: 'Your city apps', top: 'Back to the top', search: 'Search', closeSearch: 'Close search',
  filter: 'Filter', filterOn: 'Filter ({n} on)', more: 'More', showAs: 'Show as', cards: 'Cards', compact: 'Compact',
  kinds: 'What kind', where: 'Where', allKinds: 'All', done: 'Done', clear: 'Clear', close: 'Close',
  away: 'Hide until the next check', check: 'Check', checking: 'Checking',
  week: 'Day by day', going: 'Going', planned: 'Planned', inApp: '{n} in {app}', alsoIn: 'Also in', keep: 'Keep', hide: 'Hide',
  kept: 'In Wanderlist', openKept: 'Open in Wanderlist', guide: 'How it works', settings: 'Settings', toDark: 'Dark look', toLight: 'Light look',
  look: 'Appearance', help: 'Help and settings', own: 'In this app',
  prev: 'Previous', next: 'Next', others: 'Other events', position: '{n} of {total}', back: 'Back', pick: 'Choose something from the list and it opens here.', keepShort: 'Keep', openShort: 'Wanderlist',
  shared: 'In all three apps', sharedNote: 'Set once here, and Radar-B, Marquee and Wanderlist follow.',
  theme: 'Theme', system: 'As the phone', light: 'Light', dark: 'Dark',
  swipe: 'Swipe on the rows', swipeRadar: 'Right keeps, left hides',
  full: 'Full screen on tap', fullNote: 'Hides the browser’s bar from the first tap, like an installed app',
  keepTitle: 'Keep in Wanderlist', name: 'Name', date: 'Day', time: 'Time', category: 'Category', place: 'Place', cost: 'Cost (lei)',
  link: 'Link', description: 'Description', expires: 'Last day', placeHint: 'Venue, street and city, so Wanderlist can put it on the map.',
  expiresHint: 'Empty if there isn’t a real one.', cancel: 'Cancel', keepIt: 'Keep it', keepTwice: 'Keep a second copy', saving: 'Saving…',
  keepNote: 'Kept as an idea for that day, not yet as going. Tickets and photos are added in Wanderlist.',
  clash: 'That day you already have {list}.', failed: 'Could not save to Wanderlist.',
  inKept: '{n} already in Wanderlist', closing1: '1 closes within 2 weeks', closing: '{n} close within 2 weeks',
  allKept: 'Nothing left to decide here. It’s all in Wanderlist.',
  play: 'Theatre', movie: 'Cinema', concert: 'Concert', art: 'Art', culture: 'Culture', event: 'Event', venue: 'Place', discovery: 'Discovery', idea: 'Idea',
}
const RO = {
  nav: 'Aplicațiile pentru oraș', top: 'Înapoi sus', search: 'Caută', closeSearch: 'Închide căutarea',
  filter: 'Filtre', filterOn: 'Filtre ({n} active)', more: 'Mai multe', showAs: 'Arată ca', cards: 'Carduri', compact: 'Compact',
  kinds: 'Ce fel', where: 'Unde', allKinds: 'Toate', done: 'Gata', clear: 'Șterge', close: 'Închide',
  away: 'Ascunde până la următoarea verificare', check: 'Caută', checking: 'Caut…',
  week: 'Zi cu zi', going: 'Mergi', planned: 'Plănuit', inApp: '{n} în {app}', alsoIn: 'Și în', keep: 'Păstrează', hide: 'Ascunde',
  kept: 'În Wanderlist', openKept: 'Deschide în Wanderlist', guide: 'Cum funcționează', settings: 'Setări', toDark: 'Aspect întunecat', toLight: 'Aspect luminos',
  look: 'Aspect', help: 'Ajutor și setări', own: 'În această aplicație',
  prev: 'Anterior', next: 'Următorul', others: 'Alte evenimente', position: '{n} din {total}', back: 'Înapoi', pick: 'Alege ceva din listă și se deschide aici.', keepShort: 'Păstrează', openShort: 'Wanderlist',
  shared: 'În toate trei aplicațiile', sharedNote: 'Se alege o dată aici, iar Radar-B, Marquee și Wanderlist se iau după asta.',
  theme: 'Temă', system: 'Ca telefonul', light: 'Luminos', dark: 'Întunecat',
  swipe: 'Glisare pe rânduri', swipeRadar: 'Spre dreapta păstrează, spre stânga ascunde',
  full: 'Ecran complet la atingere', fullNote: 'Ascunde bara browserului de la prima atingere, ca o aplicație instalată',
  keepTitle: 'Păstrează în Wanderlist', name: 'Nume', date: 'Ziua', time: 'Ora', category: 'Categorie', place: 'Loc', cost: 'Cost (lei)',
  link: 'Link', description: 'Descriere', expires: 'Ultima zi', placeHint: 'Locul, strada și orașul, ca Wanderlist să-l pună pe hartă.',
  expiresHint: 'Gol dacă nu există una reală.', cancel: 'Renunță', keepIt: 'Păstrează', keepTwice: 'Păstrează și a doua copie', saving: 'Se salvează…',
  keepNote: 'Se păstrează ca idee pentru ziua aceea, nu ca hotărâre că mergi. Biletele și pozele se adaugă în Wanderlist.',
  clash: 'În ziua aceea ai deja {list}.', failed: 'Nu s-a putut salva în Wanderlist.',
  inKept: '{n} deja în Wanderlist', closing1: '1 se închide în sub 2 săptămâni', closing: '{n} se închid în sub 2 săptămâni',
  allKept: 'Nimic de hotărât aici. Totul e deja în Wanderlist.',
  play: 'Teatru', movie: 'Film', concert: 'Concert', art: 'Artă', culture: 'Cultură', event: 'Eveniment', venue: 'Loc', discovery: 'Descoperire', idea: 'Idee',
}
export const WORDS = { en: EN, ro: RO }
export function words(lang = 'en') {
  const dict = WORDS[lang] ?? EN
  return (key, vars) => (dict[key] ?? EN[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => vars?.[k] ?? '')
}
