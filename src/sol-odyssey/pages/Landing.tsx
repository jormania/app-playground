import { ArrowRight } from 'lucide-react'
import { Button } from '../components/Button'
import { Legs } from '../components/Leg'
import { Logo } from '../components/Logo'
import { Part } from '../components/Page'
import { Sky } from '../components/Sky'

// The intro screen shown to a genuine first-timer (and again after the databases are emptied for
// a fresh start). Generic, attribution-free language only — see CLAUDE.md.
export function LandingPage({ navigate }: { navigate: (to: string) => void }) {
  return (
    <div className="so-page so-landing">
      <Sky>
        <Logo size={56} onSky />
        <h2>Run your own Odyssey</h2>
        <div className="so-lede">
          <p>
            An Odyssey is six weeks spent installing <strong>one</strong> small behaviour by
            practising it daily — in the smallest honest version — witnessed by one other person. You
            don’t study change; you practise it into being.
          </p>
        </div>
        <button type="button" className="so-sky-action" onClick={() => navigate('/charter')}>
          Start your first Odyssey
          <ArrowRight size={18} aria-hidden />
        </button>
      </Sky>

      <p className="so-bearing">
        Transformation is the residue of what you do, quietly, on ordinary days. This app holds the
        structure and asks only that you keep showing up at low power.
      </p>

      <Part title="How it works">
        <ol className="so-numbered">
          <Step n="1" title="Write the charter">
            Turn a wish into one tiny, anchored, un-missable daily action — small enough that you
            could do it on your worst day, in about two minutes.
          </Step>
          <Step n="2" title="Run the daily loop">
            Each day: do the tiny version, mark it, write one line. Under a minute. The loop does the
            remembering so you don’t have to.
          </Step>
          <Step n="3" title="Reflect weekly">
            Once a week, read how the week actually went and change exactly one thing. The daily loop
            keeps you moving; the weekly one keeps you aimed.
          </Step>
          <Step n="4" title="Harvest, then begin again">
            At day forty-two you name what installed and decide to keep, grow, or retire it — then
            point the same method at the next thing. Learn it once; run it for life.
          </Step>
        </ol>
      </Part>

      <Part title="The six weeks">
        <Legs day={0} />
      </Part>

      <Part title="Three things to know">
        <ul className="so-stack">
          <li className="so-note">
            <strong>One behaviour at a time.</strong> Focus is the whole advantage — spend it on one
            thing and it compounds.
          </li>
          <li className="so-note">
            <strong>A miss is never a failure.</strong> A lapse is data, met warmly. The only rule
            that matters is: don’t skip two days running.
          </li>
          <li className="so-note">
            <strong>Never alone.</strong> One human buddy — just a name and an email here — who knows
            what you’re attempting. Being witnessed beats willpower; you arrange contact with them
            off-app.
          </li>
        </ul>
      </Part>

      <p className="so-note">
        New to this? Keep the gentle background notes on (Settings → Guidance) for a quiet hand along
        the way. Once it’s second nature, switch them — and this page — off.
      </p>

      <div>
        <Button onClick={() => navigate('/charter')}>
          Start your first Odyssey
          <ArrowRight size={18} aria-hidden />
        </Button>
      </div>
    </div>
  )
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <li>
      <span aria-hidden>{n}</span>
      <span>
        <strong>{title}</strong>
        {children}
      </span>
    </li>
  )
}
