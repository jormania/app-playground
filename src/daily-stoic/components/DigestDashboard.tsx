import { Fragment, useMemo, useState } from 'react';
import { Modal } from '../../ds';
import { ReflectionRecord } from '../services/NotionService';
import { Worry } from '../utils/retrospective';
import { buildDigestEntries, DayDigestEntry, CycleDigestEntry, parseReflectionQA } from '../utils/digest';
import { buildDigestMarkdown, buildDigestExportPayload, collectRecordedDays } from '../utils/digestExport';
import { getQuoteForDay, getLocalTodayStr, longDate, parseLocalDateStr, type Reading, type WeekVirtue } from '../utils/date';
import { AVAILABLE_PASSIONS } from '../data/passions';
import { moodByValue } from '../data/moods';
import { triggerHaptic } from '../../shared/haptics';
import { useCommitments } from '../lib/useCommitments';
import CycleRetrospectiveCard from './CycleRetrospectiveCard';
import VirtueEmblem from './VirtueEmblem';
import { plainText } from './CycleMosaic';
import { Cite, Laurel } from './Handbook';
import { Epigraph, Loading, Page } from './Pages';
import { Heart } from 'lucide-react';

// Same labels AmorFatiDashboard uses for these tags — they categorize what
// kind of obstacle the day's Amor Fati reframe (fateInput) was about, so
// showing the label instead of the bare tag makes that legible on its own.
const TAG_LABELS: Record<string, string> = {
  Situation: 'Situation / Events',
  Outcome: 'Outcome / Results',
  People: 'People / Frictions',
  Time: 'Time / Delays',
  Limitation: 'Limitation / Constraints',
};

// Same wording DichotomyOfControl.tsx uses for these categories.
const WORRY_CATEGORY_LABELS: Record<Worry['category'], string> = {
  'up-to-me': 'Up to Me',
  'not-up-to-me': 'Not Up to Me',
  unassigned: 'Unassigned',
};

// Trigger a client-side download of a generated file (the Digest export). The
// content is built in-memory from data already loaded, so this never leaves the
// device — no upload, no network.
function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface DigestDashboardProps {
  /** Passed through to CycleRetrospectiveCard — see its `lite` prop. */
  lite?: boolean;
  today: number;
  cycleStartDate: string;
  reflections: ReflectionRecord[];
  worries: Worry[];
  loading: boolean;
  onClose: () => void;
}

export default function DigestDashboard({
  lite = false,
  today,
  cycleStartDate,
  reflections,
  worries,
  loading,
  onClose,
}: DigestDashboardProps) {
  const [selectedDay, setSelectedDay] = useState<DayDigestEntry | null>(null);
  const [selectedCycle, setSelectedCycle] = useState<CycleDigestEntry | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const { commitments } = useCommitments();

  const entries = useMemo(
    () => buildDigestEntries(today, cycleStartDate, reflections, worries, commitments),
    [today, cycleStartDate, reflections, worries, commitments]
  );

  // Only days with something actually captured are exportable — no point
  // offering a download of an all-empty scaffold before the first entry.
  const recordedCount = useMemo(() => collectRecordedDays(entries, worries).length, [entries, worries]);

  const handleExport = (format: 'md' | 'json') => {
    const meta = { exportedAt: getLocalTodayStr() };
    if (format === 'md') {
      downloadTextFile(
        `daily-stoic-digest-${meta.exportedAt}.md`,
        buildDigestMarkdown(entries, worries, meta),
        'text/markdown;charset=utf-8'
      );
    } else {
      downloadTextFile(
        `daily-stoic-digest-${meta.exportedAt}.json`,
        JSON.stringify(buildDigestExportPayload(entries, worries, meta), null, 2),
        'application/json;charset=utf-8'
      );
    }
    triggerHaptic('light');
    setExportOpen(false);
  };

  const weekHead = (virtue: WeekVirtue, title: string, meta: string, line?: Reading | null) => (
    <div className="hb-chronicle-week">
      <VirtueEmblem virtue={virtue} />
      <div>
        <h3>{title}</h3>
        <p className="hb-meta">{meta}</p>
        {line && <p className="hb-meta">“{line.quote}” {line.author}</p>}
      </div>
    </div>
  );
  // A finished week heads its own days. The running one has no entry of its own yet.
  const first = entries[0];

  return (
    <Page title="Digest" sub="Every day, week and cycle, latest first." onClose={onClose} closeTitle="Close Digest">
      {loading ? (
        <Loading />
      ) : (
        <>
          <Epigraph title="Of remembering" />

          <div className="relative mt-6 text-center">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              disabled={recordedCount === 0}
              className="hb-sample disabled:opacity-50"
              title={recordedCount === 0 ? 'Nothing recorded to export yet' : 'Export the Digest'}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
            >
              Take a copy
            </button>
            {exportOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
                <div className="hb-menu text-left" role="menu" style={{ right: 'calc(50% - 7.5rem)' }}>
                  <button type="button" onClick={() => handleExport('md')} role="menuitem">
                    <span>To read<small>{recordedCount} {recordedCount === 1 ? 'day' : 'days'} as Markdown</small></span>
                  </button>
                  <button type="button" onClick={() => handleExport('json')} role="menuitem">
                    <span>To keep<small>Everything, as JSON</small></span>
                  </button>
                </div>
              </>
            )}
          </div>

          {first?.type === 'day' && weekHead(first.virtue, `Week ${first.cycleInfo.week}, still being written`, first.virtue)}

          {entries.map((entry) => {
            if (entry.type === 'day') {
              const said = plainText(entry.reflection?.text) || entry.reflection?.fateInput?.trim();
              const mood = moodByValue(entry.reflection?.mood);
              const blank = !entry.reflection && entry.commitments.length === 0;
              const date = parseLocalDateStr(entry.date);
              const kept = entry.commitments.filter((c) => c.status === 'kept').length;
              const broken = entry.commitments.filter((c) => c.status === 'broken').length;
              return (
                <button
                  key={`day-${entry.day}`}
                  type="button"
                  className="hb-entry"
                  data-blank={blank}
                  onClick={() => setSelectedDay(entry)}
                >
                  <span className="hb-entry-date">
                    <b>{date.getDate()}</b>
                    <span>{date.toLocaleDateString('en-GB', { month: 'short' })}</span>
                  </span>
                  <span className="min-w-0">
                    {said && <span className="hb-entry-said">{said}</span>}
                    <span className="hb-meta">
                      {date.toLocaleDateString('en-GB', { weekday: 'long' })}
                      {(kept > 0 || broken > 0) && ` · ${[kept > 0 && `${kept} kept`, broken > 0 && `${broken} broken`].filter(Boolean).join(', ')}`}
                    </span>
                  </span>
                  <span className="hb-entry-marks">
                    {mood && <mood.Icon size={17} aria-label={mood.value} />}
                    {entry.reflection?.favorite && <Heart size={15} fill="currentColor" className="text-accent" aria-label="Favorite" />}
                  </span>
                </button>
              );
            }

            if (entry.type === 'week') {
              const ledger = entry.ledger.total > 0
                ? ` · ${entry.ledger.kept}/${entry.ledger.kept + entry.ledger.broken} promises kept`
                : '';
              return (
                <Fragment key={`week-${entry.cycle}-${entry.week}`}>
                  {weekHead(
                    entry.virtue,
                    `Week ${entry.week} Complete — ${entry.virtue}`,
                    `${entry.loggedCount} of 7 days logged${ledger}`,
                    entry.quoteOfWeek
                  )}
                </Fragment>
              );
            }

            return (
              <div key={`cycle-${entry.cycle}`} className="hb-cycle-end">
                <Laurel />
                <h3>Cycle {entry.cycle} Complete</h3>
                <p className="hb-meta">
                  {longDate(entry.retrospective.dateRange.start)} to {longDate(entry.retrospective.dateRange.end)} · {entry.retrospective.consistencyRate}% of days written
                  {entry.ledger.kept + entry.ledger.broken > 0 && ` · ${entry.ledger.keptRate}% promises kept`}
                </p>
                <button type="button" className="hb-sample" onClick={() => setSelectedCycle(entry)}>
                  View full retrospective
                </button>
              </div>
            );
          })}
        </>
      )}

      {selectedDay && (
        <Modal
          open={!!selectedDay}
          onClose={() => setSelectedDay(null)}
          title={parseLocalDateStr(selectedDay.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        >
          {(() => {
            const reading = getQuoteForDay(selectedDay.day);
            const r = selectedDay.reflection;
            const qaBlocks = parseReflectionQA(r?.text);
            const dayWorries = worries.filter((w) => w.createdAt === selectedDay.date);
            const nothing =
              !(r && (r.text || r.morningIntentions || r.fateInput || r.mood || r.virtue || r.passions?.length)) &&
              dayWorries.length === 0 &&
              selectedDay.commitments.length === 0;

            return (
              <div className="hb-leaf">
                <blockquote className="hb-reading">
                  {reading.title && <p className="hb-reading-title">{reading.title}</p>}
                  <p className="hb-reading-text" data-size="kept">{reading.quote}</p>
                  <div className="hb-reading-foot">
                    <Cite reading={reading} />
                    {r?.favorite && (
                      <span className="hb-meta flex items-center gap-1.5">
                        <Heart size={14} fill="currentColor" className="text-accent" aria-hidden="true" />
                        <span>Favorited</span>
                      </span>
                    )}
                  </div>
                </blockquote>

                {r?.morningIntentions && (
                  <section><h4>Premeditatio Malorum</h4><p>{r.morningIntentions}</p></section>
                )}

                {qaBlocks.length > 0
                  ? qaBlocks.map((qa, i) => (
                      <section key={i}><h4>{qa.question}</h4>{qa.answer && <p>{qa.answer}</p>}</section>
                    ))
                  : r?.text && <section><h4>Reflection</h4><p className="whitespace-pre-wrap">{r.text}</p></section>}

                {r?.fateInput && (
                  <section>
                    <h4>Amor Fati</h4>
                    <p>{r.fateInput}</p>
                    {r.acceptanceTags && r.acceptanceTags.length > 0 && (
                      <p className="hb-meta">{r.acceptanceTags.map((t) => TAG_LABELS[t] || t).join(', ')}</p>
                    )}
                  </section>
                )}

                {r?.mood && <section><h4>It left you</h4><p>{r.mood}</p></section>}

                {dayWorries.length > 0 && (
                  <section>
                    <h4>Spheres of Choice</h4>
                    <ul className="hb-rows">
                      {dayWorries.map((w) => (
                        <li key={w.id} className="hb-row">
                          <span className={w.isResolved ? 'hb-struck' : undefined}>{w.text}</span>
                          <span className="hb-verdict">{WORRY_CATEGORY_LABELS[w.category]}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {r?.passions && r.passions.length > 0 && (
                  <section>
                    <h4>Passions</h4>
                    <p>{r.passions.map((id) => AVAILABLE_PASSIONS.find((p) => p.id === id)?.label || id).join(', ')}</p>
                  </section>
                )}

                {r?.virtue && <section><h4>Virtue</h4><p>{r.virtue}</p></section>}

                {selectedDay.commitments.length > 0 && (
                  <section>
                    <h4>Commitments</h4>
                    <ul className="hb-rows">
                      {selectedDay.commitments.map((c) => (
                        <li key={c.id} className="hb-row">
                          <span className={c.status === 'broken' ? 'hb-struck' : undefined}>{c.text}</span>
                          <span className="hb-verdict" data-verdict={c.status}>
                            {c.status === 'kept' ? 'Kept' : c.status === 'broken' ? 'Broken' : 'Unreckoned'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {nothing && <p className="hb-meta">No reflection recorded for this day.</p>}
              </div>
            );
          })()}
        </Modal>
      )}

      {selectedCycle && (
        <Modal
          open={!!selectedCycle}
          onClose={() => setSelectedCycle(null)}
          title={`Cycle ${selectedCycle.cycle} Retrospective`}
        >
          <p className="hb-meta mb-4">
            {longDate(selectedCycle.retrospective.dateRange.start)} to {longDate(selectedCycle.retrospective.dateRange.end)}
          </p>
          <CycleRetrospectiveCard retrospective={selectedCycle.retrospective} lite={lite} />
        </Modal>
      )}
    </Page>
  );
}
