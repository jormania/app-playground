/**
 * The words of the two panels every app shares (ApiSpend, BackupPanel), so the same
 * thing is called the same thing everywhere. Romanian is for KeyPath, the one app
 * that speaks it.
 */
export type PanelLanguage = 'en' | 'ro'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const en = {
  locale: 'en-GB',
  spendTitle: 'What it has cost',
  nothing: 'Nothing spent this month.',
  thisMonth: 'this month',
  earlier: 'Earlier months',
  all: 'All of it',
  byModel: 'By model',
  unsorted: 'Not sorted',
  unpriced: 'not priced here',
  underACent: 'under a cent',
  about: (d: number) => `about $${d.toFixed(2)}`,
  requests: (n: number) => plural(n, 'request', 'requests'),
  and: 'and',
  counted: (since: string, models: string) =>
    `Counted on this device from ${since}${models && `, ${models}`}, at list prices. It is an estimate: the Anthropic Console has the bill, and anything earlier.`,

  backupTitle: 'Backup',
  intro: (what: string) => `Kept only on this device: ${what}. A backup is one file to put somewhere safe.`,
  without: (what: string) => `Not in it: ${what}.`,
  last: (date: string) => `Last saved on ${date}.`,
  never: 'No backup saved yet.',
  save: 'Save a backup',
  restore: 'Restore a backup',
  shared: 'Backup shared.',
  downloaded: 'Backup saved to your downloads.',
  empty: 'There’s nothing to back up yet.',
  saveFailed: 'The backup couldn’t be saved. Try again.',
  unreadable: 'That file couldn’t be read. Nothing was changed.',
  replaceAsk: (date: string | null) => `Replace what is on this device with the backup${date ? ` from ${date}` : ''}?`,
  addAsk: (date: string | null) => `Add the backup${date ? ` from ${date}` : ''} to what is on this device?`,
  replace: 'Replace',
  add: 'Add',
  cancel: 'Cancel',
  restoring: 'Restoring…',
  restored: 'The backup is restored.',
  restoreFailed: 'The backup couldn’t be restored. Nothing was changed.',
}

const ro: typeof en = {
  locale: 'ro-RO',
  spendTitle: 'Cât a costat',
  nothing: 'Nimic cheltuit luna aceasta.',
  thisMonth: 'luna aceasta',
  earlier: 'Lunile trecute',
  all: 'În total',
  byModel: 'Pe modele',
  unsorted: 'Nesortate',
  unpriced: 'fără preț aici',
  underACent: 'sub un cent',
  about: (d) => `cam ${d.toFixed(2).replace('.', ',')} $`,
  requests: (n) => (n === 1 ? '1 cerere' : `${n} ${n === 0 || (n % 100 > 0 && n % 100 < 20) ? '' : 'de '}cereri`),
  and: 'și',
  counted: (since, models) =>
    `Numărat pe acest dispozitiv din ${since}${models && `, ${models}`}, la prețurile de listă. E o estimare: factura, și tot ce a fost înainte, e în Anthropic Console.`,

  backupTitle: 'Copie de siguranță',
  intro: (what) => `Se păstrează doar pe acest dispozitiv: ${what}. O copie de siguranță e un singur fișier, de pus la loc sigur.`,
  without: (what) => `Nu intră în ea: ${what}.`,
  last: (date) => `Salvată ultima dată pe ${date}.`,
  never: 'Nicio copie salvată încă.',
  save: 'Salvează o copie',
  restore: 'Restaurează o copie',
  shared: 'Copia a fost trimisă.',
  downloaded: 'Copia e salvată în descărcări.',
  empty: 'Nu e nimic de salvat încă.',
  saveFailed: 'Copia nu a putut fi salvată. Încearcă din nou.',
  unreadable: 'Fișierul nu a putut fi citit. Nu s-a schimbat nimic.',
  replaceAsk: (date) => `Înlocuiești tot ce e pe acest dispozitiv cu copia${date ? ` din ${date}` : ''}?`,
  addAsk: (date) => `Adaugi copia${date ? ` din ${date}` : ''} la ce e pe acest dispozitiv?`,
  replace: 'Înlocuiește',
  add: 'Adaugă',
  cancel: 'Renunță',
  restoring: 'Se restaurează…',
  restored: 'Copia e restaurată.',
  restoreFailed: 'Copia nu a putut fi restaurată. Nu s-a schimbat nimic.',
}

export const panelText = (language: PanelLanguage = 'en') => (language === 'ro' ? ro : en)
export const dayName = (iso: string, language: PanelLanguage = 'en') =>
  new Date(iso).toLocaleDateString(panelText(language).locale, { day: 'numeric', month: 'long', year: 'numeric' })
