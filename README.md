# ❄ Cone of Cold

**[coneofcold.vercel.app](https://coneofcold.vercel.app)**

A personal collection of standalone web apps built with Claude. Most are React + Vite;
a few are self-contained static HTML pages. Either way they run entirely in your browser.

---

## Apps

| App | Tags | Entry file |
| --- | --- | --- |
| [End Credits](https://coneofcold.vercel.app/end-credits-react.html) | writing · notion | `end-credits-react.html` |
| [Marginalia](https://coneofcold.vercel.app/marginalia-react.html) | writing · curation · notion | `marginalia-react.html` |
| [Liner Notes](https://coneofcold.vercel.app/liner-notes-react.html) | music · notion | `liner-notes-react.html` |
| [InFlow](https://coneofcold.vercel.app/inflow-react.html) | money · notion | `inflow-react.html` |
| [Mat Days](https://coneofcold.vercel.app/mat-days-react.html) | mindfulness · breathing · fitness · curation | `mat-days-react.html` |
| [The Long Listen](https://coneofcold.vercel.app/long-listen-react.html) | music · curation · ai · notion | `long-listen-react.html` |
| [KeyPath](https://coneofcold.vercel.app/keypath-react.html) | music · learning | `keypath-react.html` |
| [Marquee](https://coneofcold.vercel.app/marquee-react.html) | events · notion | `marquee-react.html` |
| [Radar-B](https://coneofcold.vercel.app/radar-b-react.html) | events · notion | `radar-b-react.html` |
| [Silva](https://coneofcold.vercel.app/silva-react.html) | writing · notion | `silva-react.html` |
| [Lexi5](https://coneofcold.vercel.app/lexi5-react.html) | puzzles | `lexi5-react.html` |
| [Fit Check](https://coneofcold.vercel.app/fit-check-react.html) | curation · notion | `fit-check-react.html` |
| [WhereItWent](https://coneofcold.vercel.app/where-it-went-react.html) | money · notion | `where-it-went-react.html` |
| [Click Deck (legacy)](https://coneofcold.vercel.app/click-deck-react.html) | video games · notion | `click-deck-react.html` |
| [Loom](https://coneofcold.vercel.app/loom-react.html) | productivity · notion | `loom-react.html` |
| [Daily Stoic](https://coneofcold.vercel.app/daily-stoic-react.html) | mindfulness · writing · notion | `daily-stoic-react.html` |
| [Wanderlist](https://coneofcold.vercel.app/wanderlist-react.html) | events · notion | `wanderlist-react.html` |
| [Yoru](https://coneofcold.vercel.app/yoru-react.html) | mindfulness · breathing | `yoru-react.html` |
| [Law of the Day](https://coneofcold.vercel.app/law-of-the-day-react.html) | learning · puzzles · ai | `law-of-the-day-react.html` |
| [Tempo](https://coneofcold.vercel.app/tempo-react.html) | mindfulness · breathing · fitness · productivity | `tempo-react.html` |
| [Sol Odyssey](https://coneofcold.vercel.app/sol-odysseys-react.html) | productivity · notion | `sol-odysseys-react.html` |
| [Touch Grass (legacy)](https://coneofcold.vercel.app/touch-grass-react.html) | outdoor · ai | `touch-grass-react.html` |
| [Journal of Delights (legacy)](https://coneofcold.vercel.app/journal-of-delights-react.html) | mindfulness · writing · notion | `journal-of-delights-react.html` |
| [Kettlebell Training (legacy)](https://coneofcold.vercel.app/kettlebell-training-react.html) | fitness · learning | `kettlebell-training-react.html` |
| [Touch Grass · Original (legacy)](https://coneofcold.vercel.app/touch-grass.html) | outdoor · ai | `touch-grass.html` |
| [Touch Grass · Thrive (legacy)](https://coneofcold.vercel.app/touch-grass-vio.html) | mindfulness · outdoor · ai | `touch-grass-vio.html` |
| [Touch Grass · Nora (legacy)](https://coneofcold.vercel.app/touch-grass-nora.html) | outdoor · ai | `touch-grass-nora.html` |
| [Codex Alchymicus (legacy)](https://coneofcold.vercel.app/kcd-codex.html) | video games | `kcd-codex.html` |

The "legacy" rows are older, design-locked apps kept live but not actively developed —
see [`LEGACY.md`](LEGACY.md). Every app is registered in one place,
[`src/apps-registry.js`](src/apps-registry.js), which feeds both `index.html`'s card
grid and **[The Cabinet](CABINET.md)**, a dashboard at
[coneofcold.vercel.app/cabinet.html](https://coneofcold.vercel.app/cabinet.html)
that hands off to each React+Vite app's installed PWA and gives the static apps a
plain "Open" link. Tags come from a closed list with written rules: see
[CLAUDE.md, "App tags"](CLAUDE.md#app-tags).

---

## Structure

```
/
├── index.html                      ← landing page with search + tag filter, reads src/apps-registry.js
├── cabinet.html                     ← The Cabinet dashboard entry (src/cabinet/)
├── ds-showcase.html                ← live design-system component workbench (src/ds/)
├── <app>-react.html                ← one Vite entry per React+Vite app (src/<app>/)
├── src/
│   ├── apps-registry.js            ← single source of truth for every app's card/tile data
│   ├── ds/                         ← shared design system (tokens + components) — new apps only
│   ├── shared/                     ← cross-app logic (e.g. notify/) any app may import
│   ├── sol-odyssey/, tempo/, law-of-the-day/, cabinet/   ← new apps, build on src/ds/
│   └── touch-grass/, journal/, kettlebell/               ← legacy apps, design-locked, own styling
├── public/
│   ├── touch-grass.html, touch-grass-vio.html, touch-grass-nora.html, kcd2-codex-v3.html
│   │                                ← hand-authored legacy static apps, served at the site root
│   └── <app>.webmanifest, <app>-sw.js, <app>-icon-*.png   ← per-app PWA assets
└── vite.config.js                  ← registers every React+Vite entry under build.rollupOptions.input
```

---

## Design system

New apps build on the design system in [`src/ds/`](src/ds/) — tokens + a growing set of
components (Button, Field, Modal, NumberStepper, Card, SegmentedControl, IconButton…).
Live workbench: **`/ds-showcase.html`**. The older apps and static resources are
**design-locked and out of scope for it** — see [`LEGACY.md`](LEGACY.md) for the boundary.
The one-way rule (legacy apps never import `src/ds/`) is enforced by
`src/ds/boundary.test.js` in `npm test`.

---

## Adding a new app

**Settle these before writing code:**

- **Look and language.** A new app builds on [`src/ds/`](src/ds/README.md) and is written in
  TypeScript, included in `tsconfig.json`, unless the owner decides otherwise.
- **Where its data is kept**: on the device, in Notion, or on the device with a copy in Notion.
- **Scope and milestones.** Build one milestone at a time and stop for the owner's review.
- **Attribution.** Each app has its own policy on naming its sources, and some name none on
  any screen (Sol Odyssey). Write it in the app's doc.

**Then:**

1. Register the app's entry in `vite.config.js` → `build.rollupOptions.input` (React+Vite
   apps) or drop a hand-authored `.html` file in `public/` (static apps).
2. Add its entry to the `APPS` array in [`src/apps-registry.js`](src/apps-registry.js) —
   this single file feeds both `index.html`'s card grid and [The Cabinet](CABINET.md).
   See that file's own header comment for the current field shape (`kind`, `manifest`,
   `deployed`, `tags`, …) and [`CABINET.md`](CABINET.md) for the full checklist.
3. **Add the analytics tag** — every page on this site must include it (see
   [Analytics](#analytics)).
4. Write its guide (`public/<app>-guide.html`) and its doc (`<APP>.md`), and add its row to
   the tables here and in CLAUDE.md. The doc is the spec, the build record and the changelog:
   nothing of that kind is kept in Notion.
5. **If it uses Notion**: no token or key in the repo, since each person enters
   their own in Settings. Its live databases go on a page of its own under **App Databases**,
   and an empty copy with the same columns, with nothing personal in it, under **Starter
   Templates**, linked from the guide. A column added to one is added to the other the same day.
6. `npm test`, `npm run typecheck` and `npx eslint <changed paths>`, then push. Vercel deploys
   automatically.

---

## Analytics

Traffic is tracked with **Vercel Web Analytics** (privacy-friendly, cookieless). The
dashboard is private to the Vercel project owner — Project → Analytics on
[vercel.com](https://vercel.com). It breaks down views, visitors, referrers, and
countries **per path**, so the homepage (`/`) and each app (e.g. `/touch-grass.html`)
show up as separate rows.

**Rule: every HTML page on this site includes the analytics tag** — no exceptions, so
per-app access patterns stay complete. Add it to the `<head>` of any new page:

```html
<script defer src="/_vercel/insights/script.js"></script>
```

Vercel serves that script automatically once Web Analytics is enabled for the project;
no npm package is needed. (This is separate from Speed Insights, which measures load
performance rather than traffic.)

---

## Deploy

Hosted on [Vercel](https://vercel.com) via the `jormania/app-playground` GitHub repo. Every push to `main` triggers a new deployment.
