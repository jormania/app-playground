import { useEffect, useState } from 'react'
import { RefreshCw, MonitorPlay, CloudDownload } from 'lucide-react'
import { Button, Field, Modal, SegmentedControl } from '../../ds'
import { useMatDays } from '../app/state'
import { apiCheckIds, apiFetchPage, checkLibrary, isPractice, scanChannel, videoToRecord, YWA_CHANNEL, type ChannelVideo, type CheckIds, type FetchPage } from '../lib/channel'
import { findNewSeries, type SeriesOffer } from '../lib/newSeries'
import { customSeries } from '../lib/series'
import type { SeriesDef } from '../domain/types'
import { applyAvailability, isUnavailable } from '../lib/today'
import { previewImport, type ImportPreview } from '../lib/importExport'
import { daysBetween } from '../lib/recommend'
import { localDate } from '../lib/practice'
import { ImportReview } from './ImportPanel'
import s from './screens.module.css'

/**
 * Settings → Yoga With Adriene on YouTube. Only ever on request: nothing here
 * runs on its own. "Check for updates" reads the newest uploads until it meets
 * videos you already have; "Import the whole channel" reads everything. Both
 * end in the ordinary import review. A series the app doesn't know is offered
 * first, so its days are placed as they come in.
 */
export function ChannelSync({ fetchPage = apiFetchPage(), checkIds = apiCheckIds() }: { fetchPage?: FetchPage; checkIds?: CheckIds }) {
  const { sessions, seriesDefs, preferences, savePreferences, upsertSessions, saveSeriesDef, toast } = useMatDays()
  const [goneNote, setGoneNote] = useState('')
  const [busy, setBusy] = useState<null | 'updates' | 'all'>(null)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [review, setReview] = useState<{ preview: ImportPreview; title: string; note: string } | null>(null)
  /** Series to ask about, and what to review once each has been answered. */
  const [offers, setOffers] = useState<{ list: SeriesOffer[]; mode: 'updates' | 'all'; chosen: ChannelVideo[]; note: string; defs: SeriesDef[] } | null>(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  const last = preferences.channelCheck

  useEffect(() => {
    const on = () => setOnline(navigator.onLine)
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on) }
  }, [])

  const openReview = (mode: 'updates' | 'all', chosen: ChannelVideo[], note: string, defs: SeriesDef[]) => {
    if (chosen.length === 0) {
      setProgress(mode === 'updates' ? 'You’re up to date: nothing new on the channel.' : 'Nothing to import.')
      return
    }
    setReview({
      preview: previewImport(JSON.stringify(chosen.map((v) => videoToRecord(v, undefined, defs))), 'json', sessions, new Date().toISOString(), preferences.defaultInstructor),
      title: mode === 'updates' ? `${chosen.length} new on ${YWA_CHANNEL.name}` : `${YWA_CHANNEL.name}: whole channel`,
      note,
    })
  }

  const answerOffer = (def: SeriesDef | null) => {
    if (!offers) return
    if (def) {
      saveSeriesDef(def)
      toast(`${def.name} is in your series`, 'success')
    }
    const defs = def ? [...offers.defs, def] : offers.defs
    const list = offers.list.slice(1)
    if (list.length) { setOffers({ ...offers, list, defs }); return }
    setOffers(null)
    openReview(offers.mode, offers.chosen, offers.note, defs)
  }

  const run = async (mode: 'updates' | 'all') => {
    setBusy(mode)
    setError('')
    setProgress('Asking YouTube…')
    try {
      const known = new Set(sessions.map((x) => x.youtubeVideoId).filter(Boolean))
      const scan = await scanChannel({
        mode, knownIds: known, fetchPage,
        onProgress: (read, total) => setProgress(`Read ${read}${total ? ` of about ${total}` : ''} videos…`),
      })
      const practices = scan.videos.filter(isPractice)
      const shorts = scan.videos.length - practices.length
      // An update check shows only what's new; a full import also offers to fill in videos you have.
      const chosen = mode === 'updates' ? practices.filter((v) => !known.has(v.videoId)) : practices
      const now = new Date().toISOString()
      let availabilityCheck = preferences.availabilityCheck
      setGoneNote('')
      // With the API key, the same check also asks which of your videos still play,
      // so a video Adriene made private stops being suggested. Its history stays.
      if (scan.source === 'api' && known.size) {
        try {
          setProgress('Checking your videos still play…')
          const r = await checkLibrary([...known] as string[], checkIds, (d, t) => setProgress(`Checking your videos still play: ${d} of ${t}…`))
          const changed = applyAvailability(sessions, r.checked, r.available)
          if (changed.length) await upsertSessions(changed)
          const gone = sessions.filter((x) => x.youtubeVideoId && r.checked.includes(x.youtubeVideoId) && !r.available.includes(x.youtubeVideoId)).length
          availabilityCheck = { at: now, checked: r.checked.length, gone }
          const back = changed.filter((x) => !isUnavailable(x)).length
          setGoneNote([
            gone ? `${gone} of your videos no longer play on YouTube. They’re marked and left out of suggestions; your history keeps them.` : 'Every video in your library still plays.',
            back ? `${back} came back and are suggested again.` : '',
          ].filter(Boolean).join(' '))
        } catch {
          setGoneNote('Couldn’t check whether your videos still play this time.')
        }
      }
      savePreferences({ ...preferences, availabilityCheck, channelCheck: { at: now, source: scan.source, found: practices.filter((v) => !known.has(v.videoId)).length } })
      const notes = [
        shorts ? `${shorts} short${shorts === 1 ? '' : 's'} under four minutes left out.` : '',
        'Style, body area, intensity and series are read from each title and description, and marked as a guess until you check them.',
        scan.source === 'rss' ? 'Without a YouTube API key only the 15 newest uploads are visible, without durations.' : '',
      ].filter(Boolean).join(' ')
      setProgress('')
      // Trailers count here though they're too short to import: they name the series and its length.
      const list = findNewSeries([
        ...scan.videos,
        ...sessions.filter((x) => x.tags.includes('from-channel')).map((x) => ({ title: x.title, publishedAt: x.publishedDate })),
      ], seriesDefs)
      if (list.length) setOffers({ list, mode, chosen, note: notes, defs: seriesDefs })
      else openReview(mode, chosen, notes, seriesDefs)
    } catch (e) {
      setProgress('')
      setError(e instanceof Error ? e.message : 'The channel could not be read.')
    } finally {
      setBusy(null)
    }
  }

  const age = last ? daysBetween(localDate(new Date(last.at)), localDate()) : null

  return (
    <section className={s.panel}>
      <h2><MonitorPlay size={20} style={{ verticalAlign: '-3px' }} /> {YWA_CHANNEL.name} on YouTube</h2>
      <p className={s.muted} style={{ marginBottom: 'var(--space-md)' }}>
        Bring Adriene’s videos into your library whenever you ask. Titles, lengths and dates come straight from YouTube;
        style, body area and series are read from each title and description for you to check.
        {last ? ` Last checked ${age === 0 ? 'today' : age === 1 ? 'yesterday' : `${age} days ago`}: ${last.found} new.` : ' Not checked yet.'}
      </p>
      <div className={s.row}>
        <Button onClick={() => void run('updates')} disabled={!!busy || !online}>
          <RefreshCw size={16} className={busy === 'updates' ? s.spin : undefined} /> Check for updates
        </Button>
        <Button variant="outline" onClick={() => void run('all')} disabled={!!busy || !online}>
          <CloudDownload size={16} /> Import the whole channel
        </Button>
      </div>
      {!online && <p className={s.muted} style={{ marginTop: 'var(--space-sm)' }}>You’re offline. Connect to the internet to check YouTube.</p>}
      {progress && <p className={s.muted} role="status" style={{ marginTop: 'var(--space-sm)' }}>{progress}</p>}
      {goneNote && <p className={s.muted} role="status" style={{ marginTop: 'var(--space-sm)' }}>{goneNote}</p>}
      {error && <p role="alert" style={{ marginTop: 'var(--space-sm)', color: 'var(--color-danger)' }}>{error}</p>}
      {last?.source === 'rss' && (
        <p className={s.entryMeta} style={{ marginTop: 'var(--space-sm)' }}>
          Reading the whole channel needs a free YouTube Data API key set as YOUTUBE_API_KEY on the Vercel project. Without it, only the 15 newest videos are visible.
        </p>
      )}
      {offers && <OfferSeries key={offers.list[0].name} offer={offers.list[0]} onAnswer={answerOffer} />}
      {review && <ImportReview preview={review.preview} title={review.title} note={review.note} onClose={() => setReview(null)} />}
    </section>
  )
}

/** What the channel showed of a series Mat Days doesn't know, for you to check before it's created. */
function OfferSeries({ offer, onAnswer }: { offer: SeriesOffer; onAnswer: (def: SeriesDef | null) => void }) {
  const [name, setName] = useState(offer.name)
  const [length, setLength] = useState(offer.length ? String(offer.length) : '')
  const [unit, setUnit] = useState<'Day' | 'Week'>(offer.unit)
  const n = Number(length)
  const valid = name.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 90
  const seen = offer.days.length
  return (
    <Modal open onClose={() => onAnswer(null)} title={`A new series: ${offer.name}`}>
      <form className={s.stack} onSubmit={(e) => {
        e.preventDefault()
        if (valid) onAnswer(customSeries(name, n, unit, YWA_CHANNEL.name))
      }}>
        <p className={s.muted}>
          {seen === 0 ? 'It’s announced on the channel, and its practices aren’t up yet.'
            : `${seen} ${seen === 1 ? 'practice is' : 'practices are'} up so far.`}
          {' '}Create it and each practice goes to its place as you import it.
          {offer.length ? '' : ' The titles don’t say how many practices it has, so fill that in.'}
        </p>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} hint="As it’s written in the video titles" />
        <div className={s.twoCol} style={{ alignItems: 'end' }}>
          <Field label="Number of practices" type="number" inputMode="numeric" min={1} max={90} value={length} onChange={(e) => setLength(e.target.value)} />
          <SegmentedControl label="One per" value={unit} onChange={(v) => setUnit(v as 'Day' | 'Week')} options={[{ value: 'Day', label: 'Day' }, { value: 'Week', label: 'Week' }]} />
        </div>
        <div className={s.row} style={{ justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={() => onAnswer(null)}>Not now</Button>
          <Button type="submit" disabled={!valid}>Create series</Button>
        </div>
      </form>
    </Modal>
  )
}
