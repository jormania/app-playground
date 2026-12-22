import { useEffect, useRef } from 'react'
import { Menu } from './Menu.jsx'
import { words } from './words.js'

/**
 * What stays at the top while the list scrolls: which part of it (`tabs`, on the left), how it is
 * shown (`views`, always the last icon on the right), and the week under them (`children`).
 * Tapping the tab you are on goes back to the top.
 */
export function Bar({ tabs, tab, onTab, label, views, view, onView, onTop, lang, children }) {
  const t = words(lang)
  const row = useRef(null)
  useEffect(() => { row.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' }) }, [tab])
  const now = views?.find((v) => v.id === view) ?? views?.[0]
  return (
    <div className="ct-stick">
      <div className="ct-bar">
        <div className="ct-tabs" role="tablist" aria-label={label} ref={row}>
          {tabs.map((x) => (
            <button key={x.id} type="button" role="tab" className="ct-tab" aria-selected={x.id === tab} onClick={() => (x.id === tab ? onTop?.() : onTab(x.id))}>
              {x.label}{x.count > 0 && <span className="ct-count">{x.count}</span>}
            </button>
          ))}
        </div>
        {now && (
          <Menu className="ct-views" label={`${t('showAs')}: ${now.label}`} icon={<now.Icon />}
            items={[{ heading: t('showAs') }, ...views.map((v) => ({ label: v.label, Icon: v.Icon, on: v.id === now.id, onClick: () => onView(v.id) }))]} />
        )}
      </div>
      {children}
    </div>
  )
}
