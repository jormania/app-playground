# Sol Odyssey — build rules

Sol Odyssey is an online client + engine for a six-week behaviour-change method ("an
**Odyssey**"), with **Notion as the system of record**. Source of truth is the Notion spec
*"Sol Odyssey — App Spec & Architecture Review"* (it wins over the PDF field manual on any
conflict). These rules are non-negotiable — apply them to every change here.

## Hard rules

1. **No attribution, ever.** Never name any source of the method — no people, books,
   organizations, programs, or materials — in code, UI, comments, docs, or data. Describe
   techniques generically only.
2. **Single-user MVP.** One owner. The human buddy is **name + email only**, and **the app never
   transmits anything on the user's behalf** (no server, no comms infrastructure). No in-app guide.
   *(Post-MVP: **theme presets** shipped — **eight palettes, four light + four dark** (Deep Indigo +
   six ported VS Code themes), default Deep Indigo light. The header button cycles through them in
   order (each press flips light↔dark); Settings → Appearance picks one from a swatch grid. Each is a
   `[data-theme="<id>"]` palette in `styles/tokens.css`, shared with the guide via `sol-odyssey:theme`
   — the guide follows the active preset's light/dark mode only. See `DESIGN.md` → Presets.)* Build only what the
   current milestone scopes; deferred features
   live in the spec's Roadmap. *(Post-MVP, all opt-in/user-driven: an **AI reflective companion** —
   not an AI buddy; never messages, coaches, or replaces the human buddy; **local reminders** —
   local, best-effort notifications only, nothing sent anywhere; and **buddy email drafts** — a
   button copies a formatted note to the clipboard and opens Gmail's compose window at each contact
   point (the user pastes + sends), the app still sends nothing and the buddy toggles stay manual.
   See below.)*
3. **No hardcoded credentials.** The app ships with **no Notion token and no database/data-
   source IDs**. The user enters them in **Settings**, stored on-device
   (`localStorage`, see `lib/settings.ts`). Nothing secret goes in the repo, the build, or
   env vars.
4. **Notion only via the relay.** The browser can't call Notion directly (CORS). All calls
   go through the stateless [`/api/notion`](../../api/notion.js) relay, which holds no
   secret and stores nothing — it forwards the per-request `x-notion-token`. The relay is
   **shared** with another app and pins Notion-Version `2022-06-28` (the classic, stable
   API). We use `databases/{id}/query` to read and `parent.database_id` to write, so the
   user only needs a **database link** — Settings accepts a pasted URL or a bare ID and
   `normalizeNotionId()` (in `lib/notion.ts`) reads the ID out of it.
5. **Design = Claude Design System.** Every colour/radius/duration is a semantic `--color-*` /
   `--radius-*` / `--motion-*` token (`styles/tokens.css`); components read the mapped Tailwind
   names, **never raw hex** (the Settings swatch preview is the one deliberate exception — a
   colour preview OF the palettes, sourced centrally from `PRESETS`). Body text is
   `--color-text-primary`, never the accent. Colours ship as **eight palette presets** — see
   `DESIGN.md` → Presets. Adding/rebranding a palette is a `tokens.css`-only change.

## Design-system boundary (repo convention)

This app's tokens follow the spec's **Claude Design System** convention
(`--color-background-primary`, …) and are **self-contained** under `src/sol-odyssey/`. It
does **not** import the repo's generic `src/ds/` tokens (a different convention), so the
`LEGACY.md` one-way boundary is untouched. As a new design-system app, its index card is
flagged `ds: true` (no "Legacy" chip).

## File map

```
sol-odysseys-react.html          ← entry (repo root; Vite multi-entry input)
api/notion.js                    ← shared stateless relay (reused, version-override added)
public/sol-odyssey-logo.svg      ← compass mark (logo + favicon source)
public/sol-odyssey-icon-*.png    ← generated PWA icons (npm run gen:icons)
scripts/generate-sol-odyssey-icons.mjs
src/sol-odyssey/
  main.tsx                       ← React root + QueryClient + SW registration
  App.tsx                        ← M1 shell (header + Settings)
  pages/Settings.tsx             ← token + 3 data-source IDs + buddy; "Test connection"
  lib/settings.ts                ← on-device settings (pure; tested)
  lib/notion.ts                  ← relay request builders + listActiveOdysseys (pure core; tested)
  lib/richText.ts                ← every rich_text write; chunks at Notion's 2000-char element cap
  lib/cn.ts                      ← clsx + tailwind-merge helper
  components/{Button,Field}.tsx  ← token-styled primitives
  styles/{tokens,fonts,chart,index}.css
  *.test.ts                      ← Vitest (node env)
```

## Milestones

The spec defines 6 milestones; **M1 (this one)** = scaffold + design system + relay +
Settings/"Test connection" + docs + tests. **Stop after each milestone for review.** Do
not build ahead (charter wizard, Today/tracker, weekly reflection, offline queue, harvest).

**Post-MVP shipped:**
- **Planning (draft) Odyssey** lifecycle stage (moved from the spec's Roadmap). A Charter can be
  saved as a `Status='Planning'` draft (no `Odyssey Number` until activation), edited/resumed, and
  may coexist with an Active Odyssey; "Begin" PATCHes it → Active. See the lifecycle section in
  `DESIGN.md`.
- **Optional AI reflective companion** (`lib/companion.ts`, `components/CompanionPanel.tsx`). A
  **bring-your-own Anthropic key** (Settings, on-device) + opt-in toggle; the call goes **directly
  from the browser** to Anthropic (the same pattern as Touch Grass — no server, no relay, no stored
  secret). It's a brief **reflective witness** across the reflective moments (daily check-in, weekly
  reflection, safety line, Harvest): mirrors back your words, asks at most one gentle question,
  **ephemeral** (never written to Notion). The `system` prompt is the safety surface —
  attribution-free, never prescriptive, never poses as or replaces the human buddy.
- **Commitment device — forfeit-on-lapse contract** (`components/CommitmentCard.tsx`,
  `lib/useCommitment.ts`; `writeCommitment`/`forfeitDue`). An **optional** pledge (one consequence
  for missing two days running), set pre-Day-1, surfaced on Today at the wobble/lapse. Stored in an
  optional **`Commitment` rich-text column** the user adds to the Odysseys DB (the only schema
  addition; written defensively so its absence never breaks anything). The app **witnesses; it never
  enforces, handles money, or notifies.** The companion may reflect in-role on the forfeit/at the lapse.
- **Opt-in local reminders** (`lib/reminders.ts`, `lib/useReminderSync.ts`,
  `public/sol-odyssey-notify.js`; `remindersEnabled`). Four nudges — daily/weekly/start/harvest — via
  **Periodic Background Sync** reading a shared IndexedDB snapshot (the same pattern as Touch Grass's
  `public/sw.js`). **No server, no push service.** Background delivery is Chromium + installed-PWA
  only and best-effort; degrades to the in-app surfaces elsewhere. Reuses `dailyTime`/`weeklySlot`.
- **Buddy email drafts — copy rich text → Gmail** (`lib/buddyMail.ts`, `components/BuddyEmailButton.tsx`).
  At four contact points (daily/weekly/kickoff/harvest) plus a one-time **welcome package** (Settings),
  the button copies a formatted note to the clipboard (`ClipboardItem` with `text/html` from an
  off-screen template + `text/plain` from the deterministic `emailToPlainText`), then opens Gmail's
  compose window pre-addressed (`to`+`su`); the user pastes + sends. **The app sends nothing.** Emails
  are **structured content** (`{ heading, greeting, intro, sections[], outro }`), HTML is inline-CSS +
  Unicode emojis (no SVGs/images). Buddy-facing field explanations live ONLY in `buddyWelcomeEmail`, not
  the recurring notes. Subjects include the runner's name (`Settings.userName`). The buddy toggles stay
  manual. (No `mailto:` — removed; it was plain-text-only and client-dependent.)
- **Setup + process support.** `lib/schema.ts` is the source of truth for the Notion schema;
  **Test connection now validates every property** in all 3 DBs (`runConnectionTest`) and names what
  to add. The weekly "one adjustment" can **update the active Tiny Version** (`updateTinyVersion`); the
  **Tracker edits/back-fills past days** (optional `Logged Late` checkbox, written only when set); a
  **lapse-recovery card** on Today offers to shrink the tiny version; the **buddy is now a strong
  nudge, not a hard gate**. Optional new Odysseys-DB column: `Commitment`; optional Check-ins column:
  `Logged Late`. (A "Sol Odyssey — Starter Template" Notion page with all 3 DBs lives under the spec
  page for duplication.)
