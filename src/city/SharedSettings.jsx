import { enterFullscreen, fullscreenAvailable } from '../shared/fullscreen'
import { SheetGroup } from './Sheet.jsx'
import { setShared } from './settings.js'
import { words } from './words.js'

/** A setting that is on or off: its words on the left, the switch on the right. */
export function Switch({ label, hint, checked, onChange }) {
  return (
    <label className="ct-set">
      <span><span className="ct-set__label">{label}</span>{hint && <span className="ct-set__hint">{hint}</span>}</span>
      <input type="checkbox" className="ct-switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** The first section of Settings, the same in the three apps. A change here is written to all three
 *  (settings.js), then handed to `onSet` so the open page shows it. */
export function SharedSettings({ theme, swipe, fullscreen, swipeNote, onSet, lang }) {
  const t = words(lang)
  const set = (name, value) => {
    // The tap that turns it on is a gesture the browser accepts: use it.
    if (name === 'fullscreen' && value) enterFullscreen()
    setShared(name, value)
    onSet(name, value)
  }
  return (
    <section className="ct-settings">
      <h3 className="ct-section">{t('shared')}</h3>
      <p className="ct-set__hint">{t('sharedNote')}</p>
      <SheetGroup label={t('theme')} value={theme} onChange={(v) => set('theme', v)}
        options={['system', 'light', 'dark'].map((value) => ({ value, label: t(value) }))} />
      <Switch label={t('swipe')} hint={swipeNote ?? t('swipeRadar')} checked={swipe} onChange={(v) => set('swipe', v)} />
      {/* Only where it can apply: a phone, in a browser tab. An installed app already has the screen. */}
      {fullscreenAvailable() && <Switch label={t('full')} hint={t('fullNote')} checked={fullscreen} onChange={(v) => set('fullscreen', v)} />}
    </section>
  )
}
