import { useState } from 'react'
import { Button, ConfirmModal } from '../../ds'
import { fadeRatio, daysRemaining, DEFAULT_SEASON_DAYS } from '../lib/understory'
import type { Thing } from '../lib/notion'
import { effectiveLink } from '../lib/kindInference'
import type { Source } from '../lib/sources'
import { groupNurseryBySource } from '../lib/nurseryGroups'
import { usePhotoUrl } from './usePhotoUrl'
import { useLinkPreview } from './useLinkPreview'
import { ExpandableText } from './ExpandableText'
import styles from './NurseryView.module.css'

// A little more generous than Forage's 140 — a nursery row is still meant
// to be readable enough to decide on, not just a fragment to search by.
const NURSERY_PREVIEW_LENGTH = 240

export interface NurseryViewProps {
  things: Thing[]
  /** Only for the section headings — the nursery never *sets* a source.
   *  Absent, it renders the flat list it always did. */
  sources?: Source[]
  onKeep: (id: string, note?: string) => void
  onRelease: (id: string) => void
  onDelete: (id: string) => void
  seasonDays?: number
  /** Ids of captures this device is still holding because Notion could not
   *  be reached (`lib/outbox.ts`). Said on the row, because a thing that
   *  exists only here looks otherwise identical to one that is safely in the
   *  collection — and clearing this browser's data would take it with no
   *  warning at all. */
  pendingIds?: Set<string>
}

/** Unkept arrivals, each shown with its remaining season as a fade rather
 *  than a countdown number (SILVA.md: "the understory... with their
 *  remaining season shown as a fade rather than a number"). */
export function NurseryView({
  things,
  sources = [],
  onKeep,
  onRelease,
  onDelete,
  seasonDays = DEFAULT_SEASON_DAYS,
  pendingIds,
}: NurseryViewProps) {
  // Why this, right when you decide it matters — SILVA.md's Keep → Annotate
  // step, without making Keep itself wait on it. Collapsed by default so the
  // one-tap keep nobody wants to slow down stays one tap; only a row you
  // deliberately open costs anything.
  const [openId, setOpenId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  if (things.length === 0) {
    return <p className={styles.empty}>The nursery is empty. Type or paste something to begin.</p>
  }

  // A Kobo import lands a whole season's reading at once, and a flat list of
  // three hundred rows is not something anyone decides about. Grouping is
  // presentation only — nothing here sets or changes a source, and a nursery
  // of typed captures renders exactly the list it always did.
  const groups = groupNurseryBySource(things, sources)

  const rowFor = (thing: Thing) => (
    <NurseryRow
      key={thing.id}
      thing={thing}
      seasonDays={seasonDays}
      pending={pendingIds?.has(thing.id) ?? false}
      isOpen={openId === thing.id}
      draft={drafts[thing.id] ?? ''}
      onOpen={() => setOpenId(thing.id)}
      onDraftChange={(value) => setDrafts((prev) => ({ ...prev, [thing.id]: value }))}
      onKeep={() => {
        const note = drafts[thing.id]?.trim()
        onKeep(thing.id, note || undefined)
        setOpenId(null)
      }}
      onRelease={() => onRelease(thing.id)}
      onDelete={() => onDelete(thing.id)}
    />
  )

  // What the three buttons do and what the fade means — said once, at the
  // top, because a fading row and a Release beside a Delete are otherwise
  // left for you to guess at. The season stays a fade on the rows; the
  // number lives only here, as a fact about the nursery, not a countdown.
  const intro = (
    <p className={styles.intro}>
      Captures wait here for {seasonDays} days, fading as their time runs out. <strong>Keep</strong> moves
      one into the Forest (<strong>+ Why</strong> adds a note as you do). <strong>Release</strong> lets it go,
      and you can undo it; anything left undecided is released for you at the end. <strong>Delete</strong> removes
      it entirely.
    </p>
  )

  if (groups.length === 1 && !groups[0].source) {
    return (
      <>
        {intro}
        <ul className={styles.list}>{groups[0].things.map(rowFor)}</ul>
      </>
    )
  }

  return (
    <div className={styles.groups}>
      {intro}
      {groups.map((group) => (
        <section key={group.source?.id ?? 'unsourced'} className={styles.group}>
          {group.source && (
            // The specimen label's own voice — small caps, sepia, no chip:
            // a heading over a drawer of cuttings, not a filter pill.
            <h3 className={styles.groupHeading}>
              <span className={styles.groupTitle}>{group.source.title}</span>
              {group.source.author && <span className={styles.groupAuthor}>{group.source.author}</span>}
              <span className={styles.groupCount}>
                {group.things.length} {group.things.length === 1 ? 'thing' : 'things'}
              </span>
            </h3>
          )}
          <ul className={styles.list}>{group.things.map(rowFor)}</ul>
        </section>
      ))}
    </div>
  )
}

function NurseryRow({
  thing,
  seasonDays,
  pending,
  isOpen,
  draft,
  onOpen,
  onDraftChange,
  onKeep,
  onRelease,
  onDelete,
}: {
  thing: Thing
  seasonDays: number
  pending: boolean
  isOpen: boolean
  draft: string
  onOpen: () => void
  onDraftChange: (value: string) => void
  onKeep: () => void
  onRelease: () => void
  onDelete: () => void
}) {
  const fade = fadeRatio(thing, seasonDays)
  const remaining = Math.max(0, Math.ceil(daysRemaining(thing, seasonDays)))
  // SILVA.md: the remaining season is "shown as a fade rather than a
  // number" — "No badge, no counter". The countdown that used to sit
  // under every row was exactly the debt-clock the understory is
  // designed not to be. The number survives only as a title/label, for
  // anyone who deliberately asks (and for screen readers, which cannot
  // read an opacity).
  const seasonText = remaining > 0
    ? `${remaining} day${remaining === 1 ? '' : 's'} of this season left`
    : 'fading out of the nursery'

  const [confirmingDelete, setConfirmingDelete] = useState(false)

  // A photographed page's own thumbnail, or a link's Open Graph image —
  // whichever this thing actually has. Same small framed swatch either way
  // (see NurseryView.module.css's .thumb), so a photo and a link read as
  // the same *kind* of thing here, well before either is kept — you no
  // longer have to Keep an Image thing blind just to see what you
  // photographed.
  const photoSrc = usePhotoUrl(thing.image)
  // Same fallback SpecimenPlate leans on: a Link-kind thing whose own
  // `link` is empty (hand-edited in Notion, or predating Silva's own
  // auto-fill at intake) still reads its URL straight out of a bare-URL
  // body, so the row isn't left showing inert text with nothing to tap.
  const readLink = effectiveLink(thing.body, thing.link)
  const linkPreview = useLinkPreview(readLink)
  const thumbSrc = photoSrc || linkPreview?.image || null
  // A photographed page whose transcription hasn't landed (or was skipped)
  // has an empty body — so with a decorative alt="" its row carried *no*
  // accessible content at all, just two unexplained buttons. SpecimenPlate
  // already names its photo this way; the nursery has to as well.
  const thumbAlt = thing.body
    ? ''
    : photoSrc
      ? 'A photographed page, not yet transcribed'
      : linkPreview?.title || ''

  return (
    <li
      className={styles.row}
      title={seasonText}
    >
      {/* The season fades the capture, never its buttons: a whole row at
          40% read as disabled, with Keep looking untappable on exactly the
          things closest to being released. */}
      {thumbSrc && <img className={styles.thumb} src={thumbSrc} alt={thumbAlt} loading="lazy" style={{ opacity: 0.4 + fade * 0.6 }} />}
      <div className={styles.body} style={{ opacity: 0.4 + fade * 0.6 }}>
        {thing.kind && <span className={styles.kind}>{thing.kind}</span>}
        {/* A Link thing sits here as its bare URL until Keep gives it the
         *  article's title (lib/linkFacts.ts) — so "what even is this" is a
         *  live question in exactly the state where the text alone can't
         *  answer it. Made clickable here only: the Forest already answers
         *  it with the full preview card (SpecimenPlate's LinkCard), so
         *  this stays the row's plain reading everywhere else. */}
        {readLink ? (
          <a
            className={`${styles.text} ${styles.link}`}
            href={readLink}
            target="_blank"
            rel="noopener noreferrer"
            // The row itself carries no click handler, but Keep/Release/
            // Delete sit right beside this text — stopping propagation
            // keeps a tap on the link from ever being read as a tap on
            // the row.
            onClick={(e) => e.stopPropagation()}
          >
            {thing.body}
          </a>
        ) : (
          // The nursery is a decide-fast, scan-many-rows screen — unlike
          // the Forest's own plate, which stays full length on purpose
          // (SILVA.md: a passage there must "feel set... never like a text
          // field"). A long capture here pushed Keep/Release/Delete for
          // every row after it off screen, which is a worse trade on a
          // screen built for scanning. Same ExpandableText Clearings,
          // Forage and Paths already use for the identical reason.
          <ExpandableText
            text={thing.body}
            max={NURSERY_PREVIEW_LENGTH}
            textClassName={styles.text}
            toggleClassName={styles.expandToggle}
          />
        )}
        {/* Said once, in the label voice, and never counted: a thing waiting
         *  on a signal is not a chore, and the queue drains on its own the
         *  moment there is one (App.tsx's `drainOutbox`). */}
        {pending && <span className={styles.pending}>on this device only</span>}
        <span
          className={styles.season}
          role="img"
          aria-label={seasonText}
          style={{ ['--season-left' as string]: `${Math.round(fade * 100)}%` }}
        />
        {isOpen ? (
          <textarea
            className={styles.whyInput}
            autoFocus
            rows={2}
            placeholder="Why this. What it rhymed with."
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
          />
        ) : (
          <button type="button" className={styles.whyToggle} onClick={onOpen}>
            + Why
          </button>
        )}
      </div>
      <div className={styles.actions}>
        <Button size="sm" variant="primary" onClick={onKeep}>
          Keep
        </Button>
        <Button size="sm" variant="ghost" onClick={onRelease}>
          Release
        </Button>
        {/* Below Release, and the only one that asks first — the column runs
         *  from the affirmative act down to the irreversible one. */}
        <Button size="sm" variant="ghost" onClick={() => setConfirmingDelete(true)}>
          Delete
        </Button>
      </div>
      <ConfirmModal
        isOpen={confirmingDelete}
        title="Delete this thing"
        message="This never enters the collection at all. Notion keeps it in its own trash for 30 days if you need it back. To let its season simply run out instead, use Release."
        confirmText="Delete"
        variant="danger"
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={() => {
          setConfirmingDelete(false)
          onDelete()
        }}
      />
    </li>
  )
}
