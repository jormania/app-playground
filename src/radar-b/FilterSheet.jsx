import { FilterFoot, Sheet, SheetGroup } from '../city/Sheet.jsx'
import { signalLabel } from './signals.js'
import { areaName } from './areas.js'
import { KIND_ICON } from '../city/icons.jsx'
import { words } from '../city/words.js'
import { useT } from './i18n.js'

/** The funnel's sheet: only questions that would narrow what is there, each answer with how much it
 *  would leave (`facets`, search.js). The kind is here too, where several can be chosen at once. */
export function FilterSheet({ filters, facets, onChange, onClose, resultCount, lang }) {
  const t = useT()
  const c = words(lang)
  const set = (key) => (value) => onChange({ ...filters, [key]: value })
  const active = filters.categories.length + filters.when.length + filters.areas.length + filters.signals.length + (filters.maxCost !== null ? 1 : 0)
  const nothing = !Object.values(facets).some((list) => list.length)
  return (
    <Sheet title={t('filters.title')} onClose={onClose} lang={lang}
      foot={<FilterFoot lang={lang} count={t('filters.matching', { n: resultCount })} active={active > 0} onDone={onClose}
        onClear={() => onChange({ ...filters, categories: [], when: [], areas: [], signals: [], maxCost: null })} />}>
      {nothing && <p className="ct-body">{t('filters.nothing')}</p>}
      {facets.categories.length > 0 && <SheetGroup many label={t('filters.what')} value={filters.categories} onChange={set('categories')}
        options={facets.categories.map(([value, count]) => ({ value, count, label: c(value), Icon: KIND_ICON[value] }))} />}
      {facets.areas.length > 0 && <SheetGroup many label={t('filters.where')} value={filters.areas} onChange={set('areas')}
        options={facets.areas.map(([value, count]) => ({ value, count, label: areaName(value, t) }))} />}
      {facets.when.length > 0 && <SheetGroup many label={t('filters.when')} value={filters.when} onChange={set('when')}
        options={facets.when.map(([value, count]) => ({ value, count, label: t(`when.${value}`) }))} />}
      {facets.signals.length > 0 && <SheetGroup many label={t('filters.signals')} value={filters.signals} onChange={set('signals')}
        options={facets.signals.map(([value, count]) => ({ value, count, label: signalLabel(value, t) }))}
        // A missing `family` tag is not a "no": most sources never say either way.
        note={filters.signals.includes('family') ? t('filters.familyNote') : null} />}
      {facets.prices.length > 0 && <SheetGroup label={t('filters.price')} value={filters.maxCost} onChange={set('maxCost')}
        options={[{ value: null, label: t('filters.anyPrice') }, ...facets.prices.map(([value, count]) => ({ value, count, label: value === 0 ? t('filters.free') : t('filters.upTo', { n: value }) }))]}
        note={filters.maxCost > 0 ? t('filters.unpricedNote') : null} />}
    </Sheet>
  )
}
