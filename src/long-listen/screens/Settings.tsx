import { ROOM_LABEL, ROOM_NAME } from '../app/room'
import { holdsJourney } from '../app/portable'
import { SECTION } from '../components/SectionLink'
import { NotionPanel } from '../../shared/NotionPanel'
import { parseNotionId } from '../../shared/notionId'
import { checkNotebook, relayCaller } from '../notion/mirror'
import { useEffect, useId, useState } from 'react'
import { ConfirmModal, Field, SegmentedControl } from '../../ds'
import { useLoad, useServices } from '../app/services'
import { beginSignIn, redirectUriFor, renewBy } from '../spotify/auth'
import { standingPlaylist } from '../spotify/standing'
import { canonicalTimeZone, isValidTimeZone } from '../domain/week'
import { DEFAULT_PREFERENCES, type ListenerPreferences } from '../domain/types'
import type { Look, ThemeChoice } from '../app/settings'
import { STARTER_TEMPLATE_URL } from '../app/links'
import { dateWords, messageOf } from '../components/common'
import { LevelScale } from '../components/LevelScale'
import { TIME, breadthIn, familiarityIn } from '../domain/exploration'
import { archiveNotebook } from '../notion/mirror'
import { CuratorUnavailable } from '../curation/api'
import { checkBackup } from '../store/repo'
import { copySavedAt } from '../notion/copy'
import { LostListening } from '../components/LostListening'
import { replaceJourney } from '../app/restore'
import { go } from '../app/router'
import { usage } from '../app/usage'
import type { BackupSource } from '../../shared/backup'
import { ClaudePanel } from '../../shared/ClaudePanel'
import { BackupPanel } from '../../shared/BackupPanel'
import { SettingsLayout } from '../../shared/SettingsLayout'
import { RELEASE } from '../app/release'
import s from '../styles/editorial.module.css'
import { Twisty } from '../components/Twisty'
import { forgetPlaces } from '../app/kept'
import { downloadBackup, lastBackup, saveBackup } from '../app/backup'

type Result = { ok: boolean; message: string } | null

function ResultLine({ r }: { r: Result }) {
  if (!r) return null
  return <p className={r.ok ? s.okLine : s.settingWarn} role="status">{r.message}</p>
}

/* ── the page's own building blocks: one look for every setting ─────────── */

/** A part of the page — your music, connections, the app, your data — under one accent heading. */
function Part({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={s.settingsPartBlock} aria-label={title}>
      <h2 className={s.settingsPart}>{title}</h2>
      {intro && <p className={s.settingsIntro}>{intro}</p>}
      {children}
    </section>
  )
}

/** One card of related settings, with an optional status on the right of its title. A part's only card needs no title of its own. */
function Card({ title, status, tone, id, children }: { title?: string; status?: { on: boolean; text: string }; tone?: 'danger'; id?: string; children: React.ReactNode }) {
  return (
    <div id={id} className={`${s.settingsCard} ${tone === 'danger' ? s.settingsCardDanger : ''}`}>
      {title && (
        <div className={s.settingsCardHead}>
          <h3 className={s.settingsCardTitle}>{title}</h3>
          {status && <span className={`${s.tag} ${status.on ? s.tagOn : ''}`}>{status.text}</span>}
        </div>
      )}
      {children}
    </div>
  )
}

/** A labelled control: its name above, a one-line hint below — the same for every kind of control. */
function Setting({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={s.setting}>
      <p className={s.settingLabel}>{label}</p>
      {children}
      {hint && <p className={s.settingHint}>{hint}</p>}
    </div>
  )
}

/** On or off: the name and hint on the left, the switch on the right. */
function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className={s.switchRow}>
      <div>
        <label htmlFor={id} className={s.settingLabel}>{label}</label>
        {hint && <p className={s.settingHint}>{hint}</p>}
      </div>
      <input id={id} type="checkbox" role="switch" className={s.switch} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  )
}

/**
 * A connection's fields, buttons and how-to: in the open until it works, then folded under one
 * line, so a page of connections set up months ago reads as three short cards.
 */
function Manage({ settled, value, children }: { settled: boolean; value: string; children: React.ReactNode }) {
  return settled ? <Twisty label="Manage" value={value}>{children}</Twisty> : <>{children}</>
}

/** The longer how-to, folded away until wanted — folded the way the app folds everything. */
function Steps({ summary = 'How to set it up', children }: { summary?: string; children: React.ReactNode }) {
  return (
    <Twisty label={summary}>
      <div className={s.stepsBody}>{children}</div>
    </Twisty>
  )
}

/**
 * Settings, in parts. Your music: how a week of listening should feel, what
 * goes into it and how the curator writes. Connections: Claude, Spotify and
 * Notion, each a card with its state, its fields, its actions, and the how-to
 * folded beneath. The app: one card — how
 * it looks, what you skip, the week's time zone. Your data: a backup, and a
 * fresh start. About: the release and the prompts' versions. What Claude has
 * cost is under its key. Every setting is
 * labelled the same way, every action is a button of one kind, every hint is
 * one style.
 */
export function SettingsScreen() {
  const { settings, updateSettings, prompts, room } = useServices()
  // What belongs to a room is said to be that room's (app/room.ts): its music, its journey and its backup.
  const own = room !== 'journal'
  const name = ROOM_NAME[room]
  const Name = name[0].toUpperCase() + name.slice(1)
  return (
    <div>
      {/* One line in the display type saying what the page is for (26 December 2026, the owner's ask): never the tab's own name, no eyebrow over it, no explanation under it. */}
      <h1 className={s.pageTitle}>How it works for you</h1>

      <SettingsLayout
        notion={(
          <Part title="Connections" intro="Keys and tokens stay on this device and go only to the service they belong to.">
            <SpotifySection />
            <NotionSection />
            <ClaudeSection />
          </Part>
        )}
        backup={(
          <Part title={own ? `${Name}’s data` : "Your data"} intro={own ? `Everything lives on this device. ${Name} keeps a journey of its own: a backup or a fresh start here is ${name}’s alone, and the other rooms are untouched.` : "Everything lives on this device. A backup or a fresh start here is the main hall’s; the side and back rooms keep their own."}>
            <DataSections />
          </Part>
        )}
      >
        <Part title={own ? `${Name}’s music` : "Your music"} intro={`${own ? `${Name} keeps settings of its own; the other rooms’ are unchanged by these. ` : ""}The curator follows these above anything it has inferred. A change applies to the next directions, and the week’s page offers to rework the current three for it.`}>
          <ExplorationSections />
        </Part>

        <Part title="The app">
          <Card>
            <Setting label="Theme">
              <SegmentedControl size="sm" className={s.compactTrack} label="Theme" value={settings.theme} onChange={(v) => updateSettings({ theme: v as ThemeChoice })}
                options={[{ value: 'system', label: 'Device' }, { value: 'light', label: 'Day' }, { value: 'dark', label: 'Night' }]} />
            </Setting>
            <Setting label="Look" hint="The stage is the redesign: larger type, a colour plate for each week, each work drawn from its movements. Classic is the plain printed programme. Both rooms change together.">
              <SegmentedControl size="sm" className={s.compactTrack} label="Look" value={settings.look} onChange={(v) => updateSettings({ look: v as Look })}
                options={[{ value: 'stage', label: 'Stage' }, { value: 'classic', label: 'Classic' }]} />
            </Setting>
            <Switch
              label="Listen along: just the music"
              hint={`Only the ${room === 'journal' ? 'movement' : 'track'} playing, the controls and what to listen for. No cover, drawing, notes or questions. Off, Listen along shows everything.`}
              checked={settings.justTheMusic}
              onChange={(v) => updateSettings({ justTheMusic: v })}
            />
            <Setting label="Text size">
              <SegmentedControl size="sm" className={s.compactTrack} label="Text size" value={settings.textSize} onChange={(v) => updateSettings({ textSize: v as 'standard' | 'large' })}
                options={[{ value: 'standard', label: 'Standard' }, { value: 'large', label: 'Larger' }]} />
            </Setting>
            <Switch
              label="Hide what I skip, everywhere"
              hint="Gone from the programme, the running order, the Journal, the Library and the playlist. Not deleted: the curator still knows, and a programme can show them again for a moment."
              checked={settings.hideSkipped}
              onChange={(v) => updateSettings({ hideSkipped: v })}
            />
            <TimeZoneField />
          </Card>
        </Part>
      </SettingsLayout>

      <Part title="About">
        <Card>
          <p className={s.settingText}>{RELEASE.name} · {RELEASE.date}</p>
          <Steps summary="Prompt versions">
            <p className={s.mono}>{Object.values(prompts).join(' · ')}</p>
          </Steps>
        </Card>
      </Part>


      {import.meta.env.DEV && (
        <Part title="Development">
          <Card>
            <Switch label="Use the demo curator" hint="Canned programmes, no Anthropic key." checked={settings.demo} onChange={(v) => updateSettings({ demo: v })} />
          </Card>
        </Part>
      )}
    </div>
  )
}

/** A text field that commits when you leave it, so a half-pasted key is never sent. */
function CommitField(props: { label: string; value: string; onCommit: (v: string) => void; type?: string; hint?: string; placeholder?: string; autoComplete?: string }) {
  const [v, setV] = useState(props.value)
  useEffect(() => setV(props.value), [props.value])
  return (
    <Field
      label={props.label}
      type={props.type ?? 'text'}
      value={v}
      hint={props.hint}
      placeholder={props.placeholder}
      autoComplete={props.autoComplete ?? 'off'}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => { if (v.trim() !== props.value) props.onCommit(v.trim()) }}
    />
  )
}

function ClaudeSection() {
  const { settings } = useServices()
  return (
    <Card id={SECTION.claude} title="Claude, the curator" status={{ on: Boolean(settings.anthropicKey) || settings.demo, text: settings.anthropicKey ? 'Key added' : settings.demo ? 'Demo' : 'Not set up' }}>
      <p className={s.settingText}>Sonnet writes what needs judgement — the directions, programmes and concert readings; Haiku, at a twentieth of the price, does the short reading and writing around them.</p>
      <ClaudePanel app="long-listen" ledger={usage} />
    </Card>
  )
}

/** Spotify ends a sign-in after six months: within two weeks of that, the date it will ask again; otherwise nothing. */
function renewalDue(at: number | undefined): at is number {
  return at !== undefined && at - Date.now() < 14 * 24 * 3600_000
}

/** Play through one playlist, so a single step in Spotify keeps this listening out of its recommendations. */
function StandingPlaylist() {
  const { settings, updateSettings, spotify } = useServices()
  const held = standingPlaylist()
  return (
    <>
      <Switch
        label="Keep this listening out of Spotify’s recommendations"
        hint={settings.standingPlaylist
          ? 'Play goes through one private playlist, “The Long Listen”, refilled each time. Exclude it once in Spotify (its ⋯ menu, “Exclude from your taste profile”) and Discover Weekly no longer learns from what you play here.'
          : 'Off, works play as they are, and Spotify learns from them like anything else you play.'}
        checked={settings.standingPlaylist}
        onChange={(v) => updateSettings({ standingPlaylist: v })}
      />
      {settings.standingPlaylist && (spotify.hasScope('playlist-modify-private')
        ? (held
            ? <p className={s.settingText}><a href={held.url} target="_blank" rel="noreferrer">Open “The Long Listen” in Spotify ↗</a> to exclude it.</p>
            : <p className={s.settingText}>The playlist is made the first time you press Play.</p>)
        : <p className={s.settingWarn}>Reconnect Spotify (above) to let the app keep its playlist.</p>)}
    </>
  )
}

function SpotifySection() {
  const { settings, updateSettings, spotify, testSpotify, bump } = useServices()
  const [result, setResult] = useState<Result>(null)
  const [testing, setTesting] = useState(false)
  const needsReconnect = spotify.connected && !spotify.hasScope('playlist-modify-private')
  const renewAt = spotify.connected ? renewBy(spotify.currentTokens) : undefined

  async function connect() {
    if (!settings.spotifyClientId.trim()) return setResult({ ok: false, message: 'Add your Spotify app’s Client ID first.' })
    try {
      window.location.assign(await beginSignIn(settings.spotifyClientId.trim(), redirectUriFor()))
    } catch (e) {
      setResult({ ok: false, message: messageOf(e) })
    }
  }

  async function test() {
    setTesting(true)
    setResult(null)
    try {
      const r = await testSpotify()
      const active = r.devices.find((d) => d.active)
      const devices = r.devices.length
        ? ` Devices: ${r.devices.map((d) => d.name).join(', ')}${active ? ` (playing on ${active.name})` : ''}.`
        : ' No device is open right now — open Spotify somewhere before pressing Play.'
      setResult({ ok: true, message: `Signed in as ${r.name}.${devices}` })
    } catch (e) {
      setResult({ ok: false, message: messageOf(e) })
    } finally {
      setTesting(false)
    }
  }

  const button = `${s.outlineButton} ${s.smallButton}`
  return (
    <Card id={SECTION.spotify} title="Spotify" status={{ on: spotify.connected && !needsReconnect, text: spotify.connected ? (needsReconnect ? 'Reconnect' : 'Connected') : 'Not connected' }}>
      <p className={s.settingText}>Confirms each recording exactly, notices what you’ve played, keeps each week as a private playlist, and plays on your devices (Premium).</p>
      {/* Only before connecting: changed under a live sign-in, it would break the next token refresh. */}
      {!spotify.connected && <CommitField label="Spotify Client ID" value={settings.spotifyClientId} onCommit={(v) => updateSettings({ spotifyClientId: v })} />}
      {renewalDue(renewAt) && <p className={s.settingWarn}>Spotify will ask you to sign in again around {dateWords(renewAt, settings.timeZone)}.</p>}
      {spotify.connected && <StandingPlaylist />}
      <Manage settled={spotify.connected && !needsReconnect && !renewalDue(renewAt) && result?.ok !== false} value="a test, disconnect, how it was set up">
      <div className={s.settingsActions}>
        {!spotify.connected
          ? <button className={button} onClick={connect}>Connect Spotify</button>
          : <>
              {needsReconnect
                ? <button className={button} onClick={connect}>Reconnect Spotify (adds playlists)</button>
                : <>
                    {renewalDue(renewAt) && <button className={button} onClick={connect}>Sign in again</button>}
                    <button className={button} onClick={test} disabled={testing}>{testing ? 'Testing…' : 'Test Spotify'}</button>
                  </>}
              <button className={button} onClick={() => { spotify.setTokens(null); setResult(null); bump() }}>Disconnect</button>
            </>}
      </div>
      <ResultLine r={result} />
      <Steps>
        <p>It needs a Spotify app of your own: at developer.spotify.com → Dashboard → Create app, add this redirect URI, tick “Web API”, and paste the app’s Client ID above.</p>
        <p className={s.codeBox}>{redirectUriFor()}</p>
        <p>You sign in on Spotify’s own page; this app never sees your password.</p>
      </Steps>
      </Manage>
    </Card>
  )
}

function NotionSection() {
  const { settings, updateSettings, notion, syncNotion, restoreCopy, notionState, room, repo } = useServices()
  const failing = Boolean(notion && notionState.error)
  const held = notion ? notionState.held : undefined
  const [asking, setAsking] = useState(false)
  const [bringing, setBringing] = useState<'ask' | 'busy' | null>(null)
  const [problem, setProblem] = useState<string>()
  // A stored fact read when a sync ends, and shown as a line: no reason to hold the card back.
  const { data: here } = useLoad(async () => ({ journey: await holdsJourney(repo), copied: await copySavedAt(repo) }), [repo, notionState])
  const copy = held === 'copy' ? notionState.copy : undefined
  async function bring() {
    setBringing('busy')
    setProblem(undefined)
    try { await restoreCopy() } catch (e) {
      setProblem(e instanceof CuratorUnavailable || (e instanceof Error && /Nothing here was changed/.test(e.message)) ? e.message : 'The copy couldn’t be restored just now. Nothing here was changed.')
    }
    setBringing(null)
  }
  return (
    <Card title="Notion" status={{ on: Boolean(notion) && !failing, text: notion ? (held ? 'Waiting for you' : failing ? 'Not updated' : 'Connected') : 'Not connected' }}>
      <p className={s.settingText}>Your journal and taste, mirrored to Notion as readable pages, with a full copy of this room’s journey to restore on another device.</p>
      {notion && !held && here?.copied && <p className={s.settingText}>Last copy saved {dateWords(here.copied, settings.timeZone, true)}.</p>}
      {notion && notionState.syncing && <p className={s.settingText}>Updating the notebook. After a restore this takes a few minutes; if you leave, it carries on at your next visit.</p>}
      {notion && notionState.copyError && <p className={s.settingWarn}>{notionState.copyError}</p>}
      {failing && <p className={s.settingWarn}>{notionState.error}</p>}
      {held && (
        <>
          <p className={s.settingText}>{copy
            ? `Saved ${dateWords(copy.at, settings.timeZone, true)}, with ${copy.weeks} ${copy.weeks === 1 ? 'week' : 'weeks'} in ${ROOM_NAME[room]}. Restore it to carry on from there. The other rooms have their own copies.`
            : held === 'unknown'
            ? 'To carry on with that journey here, save a backup on the device that has it, then restore it under Backup below.'
            : 'To carry on from where it is now, save a new backup on the device you used last, then restore it under Backup below.'}</p>
          {problem && <p className={s.settingWarn} role="alert">{problem}</p>}
          <div className={s.settingsActions}>
            {copy && <button className={`${s.outlineButton} ${s.smallButton}`} onClick={() => setBringing('ask')} disabled={bringing !== null || notionState.syncing}>{bringing === 'busy' ? 'Restoring…' : 'Restore the copy…'}</button>}
            <button className={`${s.outlineButton} ${s.smallButton} ${s.dangerOutline}`} onClick={() => setAsking(true)} disabled={bringing !== null || notionState.syncing}>Write to it anyway…</button>
          </div>
          <ConfirmModal
            isOpen={bringing === 'ask'}
            title={here?.journey === false ? 'Restore the copy here?' : 'Replace the journey here?'}
            message={here?.journey === false ? 'This room is empty on this device, so nothing is lost.' : 'This room’s journey on this device is replaced by the copy, and anything only on this device leaves it. It is saved to your downloads first.'}
            confirmText="Restore"
            onConfirm={() => void bring()}
            onCancel={() => setBringing(null)}
          />
          <ConfirmModal
            isOpen={asking}
            title="Write over this notebook?"
            message={held === 'copy'
              ? 'The notebook goes back to what this device knows, and later copies are made from here. The copy already in Notion stays for now, but is removed after a few newer ones unless it holds more weeks.'
              : held === 'unknown'
              ? 'The Musical taste page is replaced with what this device knows, and this week’s programme there is marked as earlier. The other pages stay, beside the ones this device adds.'
              : 'The Musical taste page and every row this backup knows go back to how they were when it was made. Pages added since stay as they are.'}
            confirmText="Write over it"
            variant="danger"
            onConfirm={() => { setAsking(false); void syncNotion({ takeOver: true }) }}
            onCancel={() => setAsking(false)}
          />
        </>
      )}
      <NotionPanel
        untitled
        template={STARTER_TEMPLATE_URL}
        connected={Boolean(notion)}
        saved={{ token: settings.notionToken, page: settings.notionPage }}
        links={[{ key: 'page', label: 'Notebook page', hint: room !== 'journal' ? `The main hall’s notebook page. ${ROOM_NAME[room][0].toUpperCase()}${ROOM_NAME[room].slice(1)} writes to a page of its own inside it, “${ROOM_LABEL[room]}”, made on the first update.` : 'The copied template, or any empty page: the app’s databases are kept in it.' }]}
        test={({ token, page }) => checkNotebook(relayCaller(token), parseNotionId(page))}
        onSave={({ token, page }) => updateSettings({ notionToken: token, notionPage: page })}
        onDisconnect={() => updateSettings({ notionToken: '' })}
        actions={<button className={`${s.outlineButton} ${s.smallButton}`} onClick={() => void syncNotion()} disabled={notionState.syncing}>{notionState.syncing ? 'Updating Notion…' : 'Update Notion now'}</button>}
      />
    </Card>
  )
}

const PREF_OPTIONS = {
  timePerWeek: (Object.keys(TIME) as ListenerPreferences['timePerWeek'][]).map((value) => ({ value, label: TIME[value].label })),
  depth: [{ value: 'concise', label: 'Concise' }, { value: 'standard', label: 'Standard' }, { value: 'deeper', label: 'Deeper' }],
  recordingEra: [{ value: 'any', label: 'Any' }, { value: 'historic-welcome', label: 'Historic' }, { value: 'modern-sound', label: 'Modern' }, { value: 'period-practice', label: 'Period' }],
  language: [{ value: 'en', label: 'English' }, { value: 'ro', label: 'Română' }],
}

const ERA_HINT: Record<ListenerPreferences['recordingEra'], string> = {
  any: 'The curator chooses freely, from any decade.',
  'historic-welcome': 'Great older recordings welcome, mono included.',
  'modern-sound': 'Recordings from about 1980 on, with modern sound; an older one only where no good modern one exists, and said so.',
  'period-practice': 'Historically informed performances, where they exist.',
}

const DEPTH_HINT: Record<ListenerPreferences['depth'], string> = {
  concise: 'Short notes.',
  standard: 'Notes of the usual length.',
  deeper: 'A little more context and history.',
}

/** What a week of listening should be like — told to the curator directly. */
function ExplorationSections() {
  const { repo, bump, say, room } = useServices()
  // The side and back rooms have one recording a work and no concertos or recording eras to choose: those
  // settings are the main hall's alone (app/room.ts, roomPreferences), and their curators are never told them.
  // The back room's music has voices as a rule, so it isn't asked about either: its "What goes in" has nothing left.
  const side = room !== 'journal'
  const back = room === 'back'
  const { data } = useLoad(() => repo.preferences(), [])
  const p = data ?? DEFAULT_PREFERENCES
  async function set<K extends keyof ListenerPreferences>(k: K, v: ListenerPreferences[K]) {
    try {
      await repo.savePreferences({ ...(await repo.preferences()), [k]: v })
      bump()
    } catch (e) {
      say(messageOf(e), 'danger')
    }
  }
  const [least, most] = TIME[p.timePerWeek].works
  const BREADTH = breadthIn(room)
  const FAMILIARITY = familiarityIn(room)
  return (
    <>
      <Card id={SECTION.week} title="Your week of listening">
        <Setting label="Music each week" hint={`${TIME[p.timePerWeek].words[0].toUpperCase()}${TIME[p.timePerWeek].words.slice(1)}${side ? '.' : `: about ${least}–${most} works, usually in two to four sections.`}`}>
          <SegmentedControl size="sm" className={s.compactTrack} label="Music each week" value={p.timePerWeek} onChange={(v) => void set('timePerWeek', v as ListenerPreferences['timePerWeek'])} options={PREF_OPTIONS.timePerWeek} />
        </Setting>
        <LevelScale
          label="How widely a week ranges"
          value={p.breadth}
          onChange={(v) => void set('breadth', v)}
          names={BREADTH}
          describe={(v) => `${BREADTH[v].words[0].toUpperCase()}${BREADTH[v].words.slice(1)}.`}
        />
        <LevelScale
          label="How well known the music is"
          value={p.familiarity}
          onChange={(v) => void set('familiarity', v)}
          names={FAMILIARITY}
          describe={(v) => `${FAMILIARITY[v].words[0].toUpperCase()}${FAMILIARITY[v].words.slice(1)}.`}
        />
        {!side && <Switch
          label="Same work, two perspectives"
          hint="Now and then, one work heard in two recordings side by side. Off: each work once a week."
          checked={p.pairs}
          onChange={(v) => void set('pairs', v)}
        />}
      </Card>

      {!back && <Card title="What goes in">
        {!side && <Setting label="Recordings" hint={ERA_HINT[p.recordingEra]}>
          <SegmentedControl size="sm" className={s.compactTrack} label="Recordings" value={p.recordingEra} onChange={(v) => void set('recordingEra', v as ListenerPreferences['recordingEra'])} options={PREF_OPTIONS.recordingEra} />
        </Setting>}
        <Switch label={side ? 'Music with voices' : 'Works with voices'} hint={side ? 'A choir, a singer, a voice without words.' : 'Choral symphonies, orchestral songs.'} checked={p.includeVoices} onChange={(v) => void set('includeVoices', v)} />
        {!side && <Switch label="Concertos" hint="Orchestra with a soloist." checked={p.includeConcertos} onChange={(v) => void set('includeConcertos', v)} />}
      </Card>}

      <Card title="The curator’s writing">
        <Setting label="How much it writes" hint={DEPTH_HINT[p.depth]}>
          <SegmentedControl size="sm" className={s.compactTrack} label="How much it writes" value={p.depth} onChange={(v) => void set('depth', v as ListenerPreferences['depth'])} options={PREF_OPTIONS.depth} />
        </Setting>
        <Setting label="Language" hint="The curator’s writing. The app itself stays in English.">
          <SegmentedControl size="sm" className={s.compactTrack} label="Language" value={p.language} onChange={(v) => void set('language', v as ListenerPreferences['language'])} options={PREF_OPTIONS.language} />
        </Setting>
      </Card>
    </>
  )
}

/** Every place's zone this browser knows, and UTC — or null where it can't list them. */
function placeZones(): string[] | null {
  if (typeof Intl.supportedValuesOf !== 'function') return null
  const zones = Intl.supportedValuesOf('timeZone').filter(isValidTimeZone)
  return zones.includes('UTC') ? zones : ['UTC', ...zones]
}

const WEEK_BEGINS = 'A new week begins at midnight on Monday in this time zone.'

/**
 * The week's time zone, chosen from a list, so only a place's zone can be
 * chosen and it is stored by its own name. Where the browser can't list its
 * zones, a field to type in, saved by the canonical name.
 */
function TimeZoneField() {
  const { settings, updateSettings } = useServices()
  const id = useId()
  const [zones] = useState(placeZones)
  const [typed, setTyped] = useState(settings.timeZone)
  if (zones) {
    const options = zones.includes(settings.timeZone) ? zones : [settings.timeZone, ...zones]
    return (
      <div className={s.setting}>
        <label htmlFor={id} className={s.settingLabel}>Time zone</label>
        <select id={id} className={s.zoneSelect} value={settings.timeZone} onChange={(e) => updateSettings({ timeZone: canonicalTimeZone(e.target.value) ?? settings.timeZone })}>
          {options.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
        </select>
        <p className={s.settingHint}>{WEEK_BEGINS}</p>
      </div>
    )
  }
  const zone = canonicalTimeZone(typed)
  return (
    <div className={s.setting}>
      <Field label="Time zone" value={typed} onChange={(e) => setTyped(e.target.value)} spellCheck={false}
        error={typed.trim() && !zone ? 'Use a place, like Europe/Bucharest — a fixed offset ignores summer time.' : undefined} hint={WEEK_BEGINS} />
      {zone && zone !== settings.timeZone && (
        <div className={s.settingsActions}>
          <button className={`${s.outlineButton} ${s.smallButton}`} onClick={() => { updateSettings({ timeZone: zone }); setTyped(zone) }}>Use this time zone</button>
        </div>
      )}
    </div>
  )
}

/** Is there a journey here to lose? Any week at all; a new device has only its settings. */
type Busy = { busy: 'restore' | 'fresh' | null; setBusy: (b: 'restore' | 'fresh' | null) => void }

/** The backup and the fresh start, never both at once: each replaces the journey the other is working on. */
function DataSections() {
  const [busy, setBusy] = useState<Busy['busy']>(null)
  return (
    <>
      <BackupSection busy={busy} setBusy={setBusy} />
      <FreshStartSection busy={busy} setBusy={setBusy} />
    </>
  )
}

function BackupSection({ busy, setBusy }: Busy) {
  const { repo, bump, settings, notion, notionState, syncNotion, room } = useServices()

  const source: BackupSource = {
    save: () => saveBackup(repo, settings.timeZone),
    last: lastBackup,
    read: async (text) => {
      let data: unknown
      try {
        data = JSON.parse(text)
      } catch {
        // A parser's message ("Unexpected token…") says nothing a listener can use.
        return { ok: false, error: 'That file isn’t a backup from this app — it couldn’t be read. Nothing here was changed.' }
      }
      // Checked before the question, so a file that would be refused never gets as far as it.
      const refused = checkBackup(data, room)
      if (refused) return { ok: false, error: refused }
      const at = (data as { exportedAt?: unknown }).exportedAt
      const replaces = await holdsJourney(repo).catch(() => true)
      return {
        ok: true, value: data, from: typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : null,
        detail: replaces ? 'The journey here is saved to your downloads first, so it can be restored in turn.' : undefined,
      }
    },
    restore: async (data) => {
      setBusy('restore')
      try {
        const replaced = await replaceJourney(repo, data, room, settings.timeZone, notion?.call)
        bump()
        // Every page is to be checked again: now, rather than at the next reload.
        if (notion) void syncNotion()
        return { ok: true, message: replaced ? 'The backup is restored. The journey it replaced is in your downloads.' : undefined }
      } catch (e) {
        // The restore is one change: whatever failed, the journey here is as it was.
        return { ok: false, error: checkBackup(data, room) ?? (e instanceof CuratorUnavailable ? e.message : 'The backup couldn’t be restored just now. Nothing here was changed.') }
      } finally {
        setBusy(null)
      }
    },
  }

  return (
    <Card title="Backup">
      {/* Held while Notion is being written: the sync would carry on writing the journey being replaced. */}
      <BackupPanel untitled source={source} what="your journey and your music settings" intro={notion ? 'Your journey and your music settings, in one file to put somewhere safe. The copy in Notion is separate.' : undefined} without="your keys" disabled={busy !== null || notionState.syncing} />
      <LostListening />
    </Card>
  )
}

/**
 * Start the journey again: a backup is saved first (the archive), the pages
 * the app wrote in Notion go to Notion's trash, and the app forgets
 * everything it holds about the journey and about you. Your settings,
 * connections and music preferences stay.
 */
function FreshStartSection({ busy, setBusy }: Busy) {
  const { repo, notion, bump, say, settings, notionState, room } = useServices()
  const [asking, setAsking] = useState(false)
  const [working, setWorking] = useState<string | null>(null)

  async function freshStart() {
    setAsking(false)
    setBusy('fresh')
    try {
      setWorking('Saving the archive…')
      await downloadBackup(repo, 'the-long-listen-archive', settings.timeZone)
      if (notion) {
        setWorking('Moving your notebook pages to Notion’s trash…')
        await archiveNotebook(notion.call, repo).catch((e: unknown) => {
          // Its own failure says what Notion did and that nothing was cleared: more use than "something didn't work".
          throw new CuratorUnavailable('failed', e instanceof Error && e.message.startsWith('Notion') ? e.message : 'Notion couldn’t be reached, so nothing was cleared. Try again in a minute.')
        })
      }
      setWorking('Clearing…')
      await repo.freshStart()
      forgetPlaces()
      bump()
      say('A fresh start. The archive was saved to your downloads.', 'success')
      go({ name: 'week' })
    } catch (e) {
      say(messageOf(e), 'danger')
    } finally {
      setWorking(null)
      setBusy(null)
    }
  }

  return (
    <Card title="A fresh start" tone="danger">
      <p className={s.settingText}>Clears the whole journey and begins again. An archive is saved to your downloads first, and it restores like any backup.</p>
      <div className={s.settingsActions}>
        <button className={`${s.outlineButton} ${s.smallButton} ${s.dangerOutline}`} onClick={() => setAsking(true)} disabled={busy !== null || notionState.syncing}>{working ?? 'Start again from nothing…'}</button>
      </div>
      <Steps summary="What it clears, and what it keeps">
        <p>Cleared: every week and programme, your listening marks and reactions, the threads, {room !== 'journal' ? '' : 'the concerts you kept and your “I’m going” marks, '}the wish for next week, the composer portraits and word definitions, and everything the curator has learned about your taste, including your notes to it. The pages the app wrote in Notion move to Notion’s trash, where they stay recoverable for 30 days.</p>
        <p>Kept: your keys and connections, your music settings, the look of the app.</p>
      </Steps>
      <ConfirmModal
        isOpen={asking}
        title="Start again from nothing?"
        message="An archive of everything is saved to your downloads first, and it restores like any backup. After that, the app keeps nothing of the journey so far."
        confirmText="Clear everything"
        variant="danger"
        onConfirm={() => void freshStart()}
        onCancel={() => setAsking(false)}
      />
    </Card>
  )
}
