import { foldText } from '../shared/text'

/** The Area column's own values, as their names are written. The stored value never changes: it is a
 *  closed Notion vocabulary the skill writes. */
const NAMES = {
  centru: 'Centru', 'centru vechi': 'Centrul Vechi', cotroceni: 'Cotroceni', floreasca: 'Floreasca', dorobanti: 'Dorobanți', armeneasca: 'Armenească',
  'bucurestii noi': 'Bucureștii Noi', 'timpuri noi': 'Timpuri Noi', tineretului: 'Tineretului', militari: 'Militari', pipera: 'Pipera',
}
export function areaName(area, t) {
  return area === 'altundeva' ? t('area.elsewhere') : NAMES[foldText(area)] ?? area
}
