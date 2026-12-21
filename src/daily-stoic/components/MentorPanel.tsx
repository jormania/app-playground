import { Compass, Loader2, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '../../ds';
import { useMentor } from '../lib/useMentor';
import type { MentorPrompt } from '../lib/mentor';
import { triggerHaptic } from '../../shared/haptics';
import { Notice } from './Pages';

interface MentorPanelProps {
  title: string;
  intro: string;
  /** Button label used to summon the first reply (e.g. "Ask for today's challenge"). */
  cta: string;
  /** The assembled prompt, or null when there isn't enough yet to ask about. */
  prompt: MentorPrompt | null;
  /** Shown in place of the button when `prompt` is null. */
  disabledHint?: string;
  /** Whether a key is present and the mentor is switched on (isMentorEnabled()). */
  enabled: boolean;
  onGoToSettings: () => void;
  icon?: LucideIcon;
}

/** The Socratic mentor's voice — a driver, not a witness. Visually distinct from
 *  the reflective cards around it. Ephemeral: the reply lives only in this view,
 *  and is never written to the record. Renders a quiet "asleep" invitation when
 *  no key is configured, so the surface is discoverable without ever nagging. */
export default function MentorPanel({
  title,
  intro,
  cta,
  prompt,
  disabledHint,
  enabled,
  onGoToSettings,
  icon: Icon = Compass,
}: MentorPanelProps) {
  const mentor = useMentor();
  const reply = mentor.reply;

  return (
    <section className="hb-letter">
      <h3>
        <Icon size={18} className="text-accent shrink-0" aria-hidden />
        {title}
      </h3>
      <p className="hb-lede">{intro}</p>

      {!enabled ? (
        <div>
          <p className="hb-lede">
            The mentor is asleep. With your own Anthropic API key it reads your practice and asks the
            question you would rather it didn’t.
          </p>
          <Button variant="secondary" size="sm" onClick={onGoToSettings}>
            Wake the mentor in Settings
          </Button>
        </div>
      ) : (
        <>
          {reply && (
            <blockquote>{reply}</blockquote>
          )}

          {mentor.error && (
            <div className="mb-4"><Notice><p>{mentor.error}</p></Notice></div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {prompt ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  triggerHaptic('light');
                  void mentor.ask(prompt);
                }}
                disabled={mentor.isPending}
                className="flex items-center gap-2"
              >
                {mentor.isPending ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden />
                ) : reply ? (
                  <RefreshCw size={16} aria-hidden />
                ) : (
                  <Compass size={16} aria-hidden />
                )}
                {mentor.isPending ? 'Thinking…' : reply ? 'Press me further' : cta}
              </Button>
            ) : (
              <p className="hb-meta">
                {disabledHint || 'Add a little more first, then ask the mentor.'}
              </p>
            )}
            {reply && (
              <span className="hb-meta">
                Not saved. It is only said here.
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
