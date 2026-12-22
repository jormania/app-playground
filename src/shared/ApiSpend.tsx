import { modelLabel, monthKey, monthName, type MonthSummary, type UsageLedger } from './apiUsage'
import { panelText, type PanelLanguage } from './panelText'
import styles from './panels.module.css'

interface Props {
  ledger: UsageLedger
  /** Whether a key is set. Without one, and with nothing ever counted, there is nothing to show. */
  hasKey: boolean
  language?: PanelLanguage
  /** A category's label in the app's language, where that isn't English. */
  labelOf?: (label: string) => string
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

/**
 * What Claude has cost on this device: this month and what it was for, then the
 * months before. The same panel in every app that asks Claude, always right under
 * the API key. Read on each render, so a key test shows at once.
 */
export function ApiSpend({ ledger, hasKey, language = 'en', labelOf = (l) => l }: Props) {
  const months = ledger.usageMonths()
  if (!hasKey && months.length === 0) return null
  const t = panelText(language)
  const money = (d: number | null) => (d === null ? t.unpriced : d < 0.01 ? t.underACent : t.about(d))
  const now = monthKey()
  const month = ledger.usageSummary(now)
  const earlier = months.filter((m) => m !== now).map((m) => ledger.usageSummary(m))
  const total = month.dollars + earlier.reduce((sum, m) => sum + m.dollars, 0)
  const row = (label: string, requests: number, dollars: number | null) => (
    <div key={label}>
      <dt>{label} <span>{t.requests(requests)}</span></dt>
      <dd>{money(dollars)}</dd>
    </div>
  )
  const forWhat = (m: MonthSummary) => (
    <>
      {m.byCategory.map((c) => row(labelOf(c.label), c.requests, c.dollars))}
      {m.unsorted && row(t.unsorted, m.unsorted.requests, m.unsorted.dollars)}
    </>
  )

  return (
    <section className={styles.panel} aria-label={t.spendTitle}>
      <h3 className={styles.title}>{t.spendTitle}</h3>
      <p className={styles.total}>
        {month.requests === 0 ? t.nothing : <><strong>{capital(money(month.dollars))}</strong> {t.thisMonth}</>}
      </p>
      {month.requests > 0 && <dl className={styles.rows}>{forWhat(month)}</dl>}
      {month.byModel.length > 1 && (
        <details className={styles.fold}>
          <summary>{t.byModel}</summary>
          <dl className={styles.rows}>{month.byModel.map((m) => row(modelLabel(m.model), m.requests, m.dollars))}</dl>
        </details>
      )}
      {earlier.length > 0 && (
        <details className={styles.fold}>
          <summary>{t.earlier}</summary>
          <dl className={styles.rows}>
            {earlier.map((m) => row(monthName(m.month, t.locale), m.requests, m.dollars))}
            <div>
              <dt>{t.all}</dt>
              <dd>{money(total)}</dd>
            </div>
          </dl>
        </details>
      )}
      <p className={styles.quiet}>
        {t.counted(
          new Date(`${ledger.since}T12:00:00Z`).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
          month.byModel.map((m) => modelLabel(m.model)).join(` ${t.and} `),
        )}
      </p>
    </section>
  )
}
