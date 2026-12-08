import { useRef, useState } from 'react'
import { SCENE_PRESETS, PRESET_ORDER, PRESET_LABELS, PRESET_BLURBS, MAX_CUSTOM_MIXES, activePreset, matchCustomMix } from './mix.js'
import { useAxisLockSlider } from '../shared/axisLockSlider.js'
import Switch from './Switch.jsx'

// "The Chorus" — Touch Grass's soundscape. A layer-blend engine ported from Yoru
// (see ambientAudio.js). The surface is arranged by how often each thing is
// wanted: what is playing and how loud; the six scenes; your saved blends; and
// only then, behind "Fine-tune", the layers, voices and shapers themselves.

// the seven blendable beds (Yoru's layers, minus its tonal drone)
const LAYERS = [
  { key: 'rain', label: 'Rain', hint: 'soft wash, droplets, and distant thunder' },
  { key: 'waves', label: 'Waves', hint: 'slow ocean surf, rising and receding' },
  { key: 'stream', label: 'Stream', hint: 'a steady brook, softly babbling' },
  { key: 'wind', label: 'Wind', hint: 'air moving through the open' },
  { key: 'leaves', label: 'Leaves', hint: 'a hush of wind through the trees' },
  { key: 'chime', label: 'Chime', hint: 'a wind chime, only now and then' },
  { key: 'warmth', label: 'Warmth', hint: 'a soft noise floor beneath it all' },
]
// the Touch Grass voices — one-shots over the bed
const VOICES = [
  { key: 'wildlife', label: 'Wildlife', hint: 'birds, crickets, a cat or a dog' },
  { key: 'omens', label: 'Omens', hint: 'a bell, a cuckoo, a wolf — the rare ones' },
  { key: 'activity', label: 'Activity', hint: 'how often the voices speak up' },
]
// global shapers (volume sits apart, at the top: it's comfort, not composition)
const SHAPERS = [
  { key: 'brightness', label: 'Brightness', hint: 'the tone, from dark to airy' },
  { key: 'motion', label: 'Swell', hint: 'how much it swells and gusts' },
  { key: 'pace', label: 'Pace', hint: 'how fast it drifts and swells' },
]

const MAX_MIX_NAME_LEN = 18

// one slider row — a real component (not a plain render function) so it can
// call the axis-lock touch hook itself; see axisLockSlider.js for why a native
// touch-action alone isn't enough to stop a scroll gesture nudging the value.
function SliderRow({ id, label, hint, value, onChange, scrollRef }) {
  const pct = (value / 10) * 100
  const drag = useAxisLockSlider({ min: 0, max: 10, step: 1, onValue: onChange, scrollRef })
  return (
    <div className="tg-slider-row">
      <label className="tg-slider-label" htmlFor={id}>
        <span>{label}</span>
        <span className="tg-slider-value">{value}</span>
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={10}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="tg-slider"
        style={{ '--tg-fill': `${pct}%` }}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...drag}
      />
      {hint && <span className="tg-slider-hint" id={`${id}-hint`}>{hint}</span>}
    </div>
  )
}

export default function MixerPanel({
  mix, onChange, onReset, onClose, mixLabel, onBasis,
  customMixes = [], onSaveMix, onDeleteMix,
  soundOn, onToggleSound,
  stereoOn = true, onToggleStereo, voicesOn = true, onToggleVoices,
}) {
  const [addingMix, setAddingMix] = useState(false)
  const [mixName, setMixName] = useState('')
  const [fine, setFine] = useState(false)
  const [undo, setUndo] = useState(null) // { mix, label } — what was playing before the last pick
  const [confirmDelete, setConfirmDelete] = useState(null)
  const scrollRef = useRef(null)

  const active = activePreset(mix)
  const activeCustom = matchCustomMix(mix, customMixes)
  const full = customMixes.length >= MAX_CUSTOM_MIXES
  const canSave = !activeCustom && !full

  const level = (key) => (typeof mix[key] === 'number' ? mix[key] : 5)
  const setLevel = (key, value) => onChange({ [key]: value })

  // choosing a scene or a blend plays it at once — that is the preview — and
  // keeps the previous mix one tap away
  function choose(next, name) {
    setUndo({ mix: { ...mix }, label: mixLabel })
    onChange(next)
    onBasis(name)
  }
  function revert() {
    if (!undo) return
    onChange(undo.mix)
    // going back to a named scene or blend keeps that name as the basis, so a
    // later tweak still reads "Forest, adjusted"
    onBasis(/, adjusted$|^Your own blend$/.test(undo.label) ? null : undo.label)
    setUndo(null)
  }

  const submitSave = () => {
    if (!mixName.trim() || !onSaveMix) return
    const saved = onSaveMix(mixName)
    if (saved) onBasis(saved)
    setMixName('')
    setAddingMix(false)
  }

  const row = ({ key, label, hint }) => (
    <SliderRow key={key} id={`tg-mix-${key}`} label={label} hint={hint} value={level(key)} onChange={(v) => setLevel(key, v)} scrollRef={scrollRef} />
  )

  return (
    <div className="tg-back-panel">
      <div className="tg-back-scroll" ref={scrollRef}>
        <section className="tg-sec">
          <Switch label="Ambient sound" checked={soundOn} onChange={onToggleSound} />
          <p className="tg-now" role="status">
            <span className="tg-now-label">{soundOn ? 'Now playing' : 'Ready, but sound is off'}</span>
            <span className="tg-now-name">{mixLabel}</span>
          </p>
          {undo && (
            <div className="tg-btn-row">
              <button type="button" className="tg-btn" onClick={revert}>Back to {undo.label}</button>
            </div>
          )}
          <SliderRow id="tg-mix-volume" label="Volume" value={level('volume')} onChange={(v) => setLevel('volume', v)} scrollRef={scrollRef} />
        </section>

        <section className="tg-sec">
          <h2 className="tg-sec-title">Soundscapes</h2>
          <div className="tg-scenes">
            {PRESET_ORDER.map((key) => (
              <button
                key={key}
                type="button"
                className={`tg-scene${active === key ? ' is-on' : ''}`}
                aria-pressed={active === key}
                onClick={() => choose({ ...SCENE_PRESETS[key] }, PRESET_LABELS[key])}
              >
                <span className="tg-scene-name">{PRESET_LABELS[key]}</span>
                <span className="tg-scene-desc">{PRESET_BLURBS[key]}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="tg-sec">
          <h2 className="tg-sec-title">Your mixes</h2>
          {customMixes.length === 0 && !addingMix && (
            <p className="tg-set-note">Adjust a scene below, then save it here to come back to. Up to {MAX_CUSTOM_MIXES}.</p>
          )}
          {customMixes.length > 0 && (
            <ul className="tg-mixes">
              {customMixes.map((m) => (
                <li key={m.id} className={`tg-mixitem${activeCustom && activeCustom.id === m.id ? ' is-on' : ''}`}>
                  {confirmDelete === m.id ? (
                    <>
                      <span className="tg-confirm-q">Delete “{m.name}”?</span>
                      <button type="button" className="tg-btn tg-btn-danger" onClick={() => { onDeleteMix(m.id); setConfirmDelete(null) }}>Delete</button>
                      <button type="button" className="tg-btn" onClick={() => setConfirmDelete(null)}>Keep</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="tg-mixitem-play" aria-pressed={!!activeCustom && activeCustom.id === m.id} onClick={() => choose({ ...m.mix }, m.name)}>
                        {m.name}
                      </button>
                      <button type="button" className="tg-mixitem-x" aria-label={`Delete ${m.name}`} onClick={() => setConfirmDelete(m.id)}>×</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {addingMix ? (
            <form className="tg-key-form" onSubmit={(e) => { e.preventDefault(); submitSave() }}>
              <label className="tg-visually-hidden" htmlFor="tg-mixname">Name for this mix</label>
              <input
                id="tg-mixname"
                className="tg-input"
                autoFocus
                type="text"
                value={mixName}
                maxLength={MAX_MIX_NAME_LEN}
                placeholder="A name, two words at most"
                onChange={(e) => setMixName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAddingMix(false); setMixName('') } }}
              />
              <div className="tg-btn-row">
                <button type="submit" className="tg-btn tg-btn-primary" disabled={!mixName.trim()}>Save mix</button>
                <button type="button" className="tg-btn" onClick={() => { setAddingMix(false); setMixName('') }}>Cancel</button>
              </div>
            </form>
          ) : (
            onSaveMix && (
              <div className="tg-btn-row">
                {canSave && <button type="button" className="tg-btn" onClick={() => setAddingMix(true)}>Save what’s playing…</button>}
                {full && !activeCustom && <p className="tg-set-note">All {MAX_CUSTOM_MIXES} places are taken; delete one to save another.</p>}
              </div>
            )
          )}
        </section>

        <section className="tg-sec">
          <button type="button" className="tg-disclosure" aria-expanded={fine} aria-controls="tg-finetune" onClick={() => setFine(f => !f)}>
            <span className="tg-sec-title">Fine-tune</span>
            <span className="tg-disclosure-sub">{fine ? 'Hide the layers' : 'Layers, voices, tone and stereo'}</span>
            <span className="tg-chev" aria-hidden="true">{fine ? '⌃' : '⌄'}</span>
          </button>
          {fine && (
            <div id="tg-finetune" className="tg-finetune">
              <h3 className="tg-sub-title">Layers</h3>
              {LAYERS.map(row)}
              <h3 className="tg-sub-title">Voices</h3>
              {onToggleVoices && (
                <Switch label="Living voices" checked={voicesOn} onChange={onToggleVoices} note={voicesOn ? 'Birds by day, crickets and an owl by night, and the rare omens.' : 'Beds only; no birds or omens.'} />
              )}
              {VOICES.map(row)}
              <h3 className="tg-sub-title">Shape</h3>
              {SHAPERS.map(row)}
              {onToggleStereo && (
                <Switch label="Wide stereo" checked={stereoOn} onChange={onToggleStereo} note={stereoOn ? 'The beds spread around you (best on headphones).' : 'The beds sit in the centre.'} />
              )}
              <div className="tg-btn-row">
                <button type="button" className="tg-btn" onClick={() => { setUndo({ mix: { ...mix }, label: mixLabel }); onReset(); onBasis(null) }}>Start again from Forest</button>
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="tg-back-foot">
        <button type="button" className="tg-btn tg-btn-primary" onClick={onClose}>Done</button>
      </div>
    </div>
  )
}
