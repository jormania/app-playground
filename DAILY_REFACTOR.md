# Daily refactor — the autonomous upkeep agent

An agent that improves this repository two items every morning, one PR each, without
asking first. It picks its own work from a queue, implements it, proves it
green, opens a pull request, and — for the two classes that cannot change what
you see — merges that pull request itself. Review happens afterwards, on the PR.

The bargain is deliberate: a day's output is small enough to read over coffee,
so the cost of a bad one is a `git revert`, not an incident. Everything below
exists to keep that bargain honest.

> **The failure mode this system is built against is silent success.** Every
> failure in its short history has been a green tick over an empty result. Guards
> here are weighted accordingly: they fail loudly, or they fail open, and almost
> never quietly.

---

## The moving parts

| Piece | What it holds |
|---|---|
| [`.github/workflows/daily-refactor.yml`](.github/workflows/daily-refactor.yml) | The runner, the schedule, and every check that runs *after* the agent stops |
| [`.claude/skills/daily-refactor/SKILL.md`](.claude/skills/daily-refactor/SKILL.md) | The procedure the agent follows — ten steps, and the hard rules |
| [`REFACTOR_BACKLOG.md`](REFACTOR_BACKLOG.md) | The queue. Edit by hand; the order **is** the priority |
| [`scripts/build-meta.js`](scripts/build-meta.js) | The counts stamped into the front page footer, with their rules written down and tested |
| `index.html` footer | Where you see all of it without opening GitHub |

The workflow supplies only a runner that already has the repo and push rights.
It deliberately holds no procedure: the skill is editable without touching CI,
and the workflow is auditable without reading prose.

---

## When it runs

```yaml
- cron: '41 22 * * *'  # 22:41 UTC — 01:41 Bucharest next day, 00:41 in winter
- cron: '41 0 * * *'   # 00:41 UTC — 03:41 Bucharest, backstop, usually skipped
```

Every morning in Bucharest, plus a **Run workflow** button for testing. Note the
first cron fires the *evening before*. Fridays are discovery, the other six
mornings take items. It was every weekday until 2026-10-09,
then Monday, Wednesday and Friday to spare the weekly subscription limit (see
"Model and costs"), and every day since 2026-11-24, when the backlog had grown
to 32 open items under three runs a week.

**GitHub's queue fails in two independent ways, and both have happened here.**
Their docs cover the first: the `schedule` event "can be delayed during periods
of high loads", "high load times include the start of every hour", and "if the
load is sufficiently high enough, some queued jobs may be dropped."

- **Dropped.** The original `3 2 * * 1-5` sat three minutes past the hour. On
  2026-09-15 it never fired at all — no run, no delay, no record. Odd minutes and
  a second draw address this.
- **Delayed.** On 2026-09-16 the run did fire, four and a half hours late, landing
  at 08:13 Bucharest. Another attempt cannot fix that; only a bigger cushion can.

Hence the evening start. **22:41 UTC is the earliest hour that is already
"tomorrow" in Bucharest in both seasons** — 21:41 plus winter's +2 is still the
same day — which is why the hour looks arbitrary and is not. It leaves 5h19m of
slack in summer and 6h19m in winter before 07:00, against 3h19m before.

**A consequence worth knowing:** the runner's own UTC date is then *yesterday*.
A `Work out which morning this is` step computes the Bucharest date and weekday
and passes both into the agent's prompt, and the gate compares Bucharest dates
rather than UTC ones, so a run and its backstop on either side of UTC midnight
are recognised as the same morning. Nothing in the run may use bare `date +%F`.

**The `gate` job** decides whether the backstop proceeds. It stands down if any
run already went out this Bucharest morning, and goes ahead otherwise. It is a backstop for a
dropped cron, **not a retry**: a run that failed on its own merits should not
burn a second slice of the backlog.

The gate is written to fail *open*, in both halves:

- The step carries no `set -e`, and every path ends at a decision it writes last,
  so it cannot die before speaking.
- The job condition is `!cancelled() && needs.gate.outputs.run != 'false'` — only
  an explicit stand-down stops the morning. A gate that errored, timed out, or
  produced no output lets the day through.

Getting that backwards costs one duplicate PR. Getting it the other way costs the
whole day, quietly. (It was briefly backwards, on 2026-09-15, between two commits
an hour apart.)

---

## Classes — the autonomy dial

Every backlog item carries a class. Until 2026-12-10 the class decided who may
put the item on the queue and whether its PR merged itself; since then **every
class is queued by the agent and merges itself** after the independent check, at
the owner's request. The class still decides the proof.

| Class | What it is | Agent may queue it? | Auto-merges? | Proof required |
|---|---|---|---|---|
| `refactor` | Behaviour-preserving restructuring | **yes** | **yes** | Existing suite, green against the moved code |
| `modernise` | Dep currency, deprecated APIs, coverage, doc drift | **yes** | **yes** | Suite green; for a dep bump, what changed in its release notes |
| `qol` | Small user-visible improvement | **yes** (since 2026-12-10) | **yes** (since 2026-12-10) | A test pinning the new behaviour, plus screenshots |
| `visual` | SVG, icons, spacing, motion, empty states | **yes** (since 2026-12-10) | **yes** (since 2026-12-10) | Screenshots: both themes, 390px and desktop |
| `idea` | A proposal not yet worked out | n/a | n/a | Promoted to a real class before anyone builds it |

The line is *what you'd notice when you open an app*. `refactor` and `modernise`
have a mechanical notion of correctness and a small blast radius, so they run
free. `qol` and `visual` change what you see; they used to wait for a human, and
since 2026-12-10 they go live once green, with the PR and its screenshots as the
after-the-fact record. The skill has the agent mark an item `blocked` with the
question rather than guess at anything you would have to undo.

**Steering is now by deletion.** The agent files items of every class straight
into the main list. To stop one, delete it from the backlog before a morning
takes it; to undo a merged one, revert its PR. `## Proposed` stays in the file,
empty.

**The class line is load-bearing.** It is the agent's own declaration of whether
its change may reach production unread. The skill says so plainly: if a
"refactor" turns out to alter behaviour even slightly, it is not a refactor.

---

## One run, start to finish

**1 — Orient.** Branch off fresh `origin/main` as `claude/refactor-<date>`,
appending `-2`, `-3` if that name is taken. Never stack on yesterday's branch;
each day's PR must be independently mergeable and independently discardable.
Never force-push over an existing `claude/refactor-*` branch — one is probably
behind a PR someone is reading.

**2 — Check what's in flight.** Open `claude/refactor-*` PRs carry a
`Backlog-Item:` line; those items are claimed and get skipped. **At six open PRs
the agent stops** and says the queue is backed up. An unreviewed pile that grows
without bound is worse than no refactors at all.

**3 — Pick.** The topmost eligible item, and the order is absolute. Eligible
means: in the main list rather than `## Proposed`; state `open`; not claimed by
an open PR; not marked *not agent-executable*. **Class is not part of the test**
— a `visual` item on top is today's item. Every item passed over is named in the
PR body with the condition that made it ineligible; there is no other kind of
skip. An item found to be a bad idea is marked `dropped`, one that cannot be
finished is marked `blocked`, one that is too big is split — each a visible
backlog change, never a silent jump to the next header.

**Every Friday is a discovery run**, and the other six mornings take items. The
workflow's first step decides it from the Bucharest date and hands the agent a
`Discovery morning: true|false` line, so a run and its backstop always agree;
`scripts/daily-refactor-chooser.test.js` pins the calendar. History: weekly at
first, every other Friday from 2026-10-09 to spare the weekly subscription limit
(discovery is the longest open-ended Opus session), weekly again from
2026-11-24 alongside daily runs — up to five findings a week against about
twelve items taken. On a discovery morning nothing is fixed and nothing ships
but the backlog.

**Since 2026-11-24 the read is held to five rules** (the skill's step 3 has the
wording): at most three findings, each with a `Fails when:` line naming a
concrete failure, so "has no test" alone no longer qualifies; up to three weak
open items pruned per read (agent-added `refactor`/`modernise` only, never a
human-approved `P-` item); bugs placed at the top rather than appended; and
date-dependent time bombs on the checklist. A review that day found the four
reads since 2026-10-09 had added 21 items, filled their quota every time, had
none worked yet because new items queue at the bottom, and had missed the Lexi5
date failure that broke the suite the same day. The session reads the codebase
against current standards and appends up to five findings, each with a class, an
`Impact:` line and a concrete file path — then opens a backlog-only PR like any
other run. Findings that stay on a branch nobody visits are findings that die.

**4 — Size.** Target a diff reviewable in ten minutes. Anything larger is split
*in the backlog* into numbered slices, and only the first is done.

**5 — Execute.** Hard rules, each a failed run rather than a judgement call:
never push to `main`; never add a new top-level `api/*.js` (the repo sits at the
Vercel Hobby cap of 12); never make a legacy app import from `src/ds/`; never
skip, disable or weaken a test; never remove a service-worker
`import.meta.env.PROD` guard; never import a `@fontsource` family by bare name.
No new runtime dependencies.

**6 — Screenshots** (`qol` and `visual` only). Preview deploys are off for
`claude/*`, so a picture in the PR is the only look you get before merging. Four
captures before and after: light and dark, 390px and desktop, against
`npm run build && npm run preview` rather than the dev server. Playwright is a
devDependency so the library is installed, but **the browser binary is not** —
a runner needs `npx playwright install --with-deps chromium` first. They go on
the orphan `claude/shots` branch, which is never merged and only ever grows,
and are embedded by raw URL.

**7 — Prove.** All three gates, every run: `npm test -- --run`,
`npm run typecheck`, `npx eslint <changed paths>`. If they will not go green,
**the work is thrown away** — branch deleted, item marked `blocked` with the
reason, no PR. Never push a red branch to see what CI says.

**8 — Record.** In the same commit: mark the item `done`, and append at most
three new candidates. A proposal only reaches the queue when that day's PR
merges, so the agent checks open PRs for the same idea before writing it again.

**9 — Land.** Push, open a PR against `main`, ready for review, with
`Backlog-Item:` and `Class:` lines and a **`@jormania` mention as the body's
first line** (see *Reaching a human*, below). Then write
`/tmp/refactor-result.json` — uncommitted — which is how the workflow learns
what happened:

```json
{"branch": "claude/refactor-2026-09-14", "class": "refactor", "pr": 59, "outcome": "shipped"}
```

**10 — Report.** The closing report leads with the class and one sentence on
what you'd notice, and ends with verbatim merge instructions and a real PR
number. "Nothing changes on screen" is a preferred opening when true — a
dependency bump and a redesigned empty state must not arrive reading identically
on a phone.

---

## What happens after the agent stops

Everything below the agent's step in the workflow runs where the agent cannot
influence it. That separation is the point: **a run that merges to production on
its own must not be the thing that decides it passed.**

0. Before any of it — and before today's branch exists — **stale refactor
   branches are pruned**. A branch is removed only if it is `claude/refactor-*`,
   has pull requests, and **every one of them was merged**. Closed without
   merging is not good enough: those commits never reached `main`, so the branch
   is the only place they exist. No PR at all likewise means keep — that is a run
   that pushed and failed to open one. The answer from the API must parse as two
   numbers or the branch is kept; anything else means we do not know, and not
   knowing means keep. The step is `continue-on-error` and every failure path
   keeps the branch, because tidying must never cost a morning. `claude/shots`
   does not match the pattern and is never in scope.

1. **Publish the report** to the run summary, parsed out of the action's output.
2. **Assert nothing reached `main`.** Pushing to `main` is forbidden in three
   separate places, so this should never fire — which is exactly why it is
   asserted rather than assumed.
3. **Verify and merge each PR, in the order opened** (at most two a run, since
   2026-11-18). The result file is read defensively — missing or malformed means
   "nothing to merge", never a red run. For each entry: a `branch` that isn't
   `claude/refactor-*` is refused outright; the PR is confirmed as this run's
   (head ref matches the branch, head repo is this repo, base is `main`, state is
   open — with auto-merge on, a wrong number would merge something else
   entirely); if an earlier PR this run was just merged, the branch is brought up
   to date with `main` first, and left for you if that fails; then the branch is
   checked out clean into its own worktree and put through `npm ci` and all three
   gates, so anything that only passed in the agent's working tree dies here;
   finally `refactor|modernise` → squash and delete the branch, everything else
   left for you with a line in the summary saying why. One PR failing never stops
   the other being looked at. `scripts/daily-refactor-merge.test.js` runs this
   step as written against stand-ins for `gh`, `git` and `npm`.
4. **Fail loudly if the run got stuck.** See below.

---

## Reaching a human

GitHub's defaults are the constraint: a *successful* workflow emails nobody, and
a bot-opened PR on a repo you merely own may not notify you either. Two channels
were chosen because they work without anyone changing a setting.

**`@jormania` as the PR body's first line.** A mention notifies under
"Participating and @mentions" — the notification class essentially nobody turns
off — regardless of watch state. It is delivery, not decoration. A future run
tidying it away as noise would silently sever the reporting channel, which is why
both the skill and the workflow prompt say so explicitly.

**A stuck run fails on purpose.** GitHub *does* email about failed workflows by
default, so the final step borrows that alarm:

| `outcome` | Meaning | Run result |
|---|---|---|
| `shipped` | A PR exists | quiet, green |
| `nothing-eligible` | Backlog empty, or the six-PR queue was full | quiet, green |
| `blocked` | Tried and could not finish — gates red, push failed, item wrong on contact | **fails** |
| *missing, empty, corrupt, unrecognised* | The session stopped early — turn limit, crash, timeout | **fails** |

That last row matters more than it looks. The skill writes the result file on
every path it can finish, so its absence is evidence, not an edge case. Before
2026-09-15 a session that died partway printed `Outcome: unrecorded` and exited 0
— green tick, empty repository, no email. That is precisely how the first two
runs passed unnoticed.

A run that correctly did nothing stays quiet. Crying wolf on calm mornings is how
a person learns to ignore the alert that matters.

---

## Where you see it

The front page footer carries the automation's vital signs, in three layers that
degrade independently:

- **Daily upkeep** and **Checks**: the last run on `main` of the refactor and of CI, in words
  (passed, how long ago, which run). Each row starts as GitHub's own static badge and keeps it
  when the API below is unreachable, so it always says pass or fail.
- **In the queue**: backlog depth, proposals, and how many `claude/refactor-*` PRs are waiting
  against the six that pause the workflow. Three unauthenticated GitHub calls in all, each
  independent of the others and every failure silent; backlog depth is stamped at build time, so
  it paints first and survives a rate-limited or offline GitHub alone.
- **This build**: commit, deploy time, branch when it isn't `main`, and gauges
  for the two Vercel ceilings this repo has actually hit. Both appear only once
  they have something to say — the serverless-function count (visible from 10, red
  at the 12 cap), and the built size of `dist/` (visible from 20 MB, red at 40 MB,
  against a usual ~10 MB). Stamped at build
  time by `buildMetaPlugin` in `vite.config.js`, so it costs nothing against
  GitHub's 60-requests/hour unauthenticated limit and always describes the build
  you are looking at. The counting rules live in `scripts/build-meta.js` and are
  tested — a gauge that silently under-reports is worse than no gauge.

  The size gauge is the one exception to "stamped by `buildMetaPlugin`": a
  bundle's weight is not knowable from `transformIndexHtml`, which runs while the
  bundle is still being made, so `stampBuildSizePlugin` measures the finished
  output and writes the tag into the emitted HTML from `closeBundle` instead. That
  hook is ordered `post` deliberately — vite-plugin-pwa generates its service
  workers from a post hook of its own, and measuring before them under-reports.

---

## Running it, and steering it

**To change what it does next:** reorder `REFACTOR_BACKLOG.md`. The agent always
takes the topmost eligible item, so the order of that file is the steering wheel —
including when that means several `visual` PRs in a row waiting on you. Spacing
review-needed items between self-merging ones is a good habit when arranging the
queue; it is not something the agent will do for you by skipping.

**To stop an item:** delete it from the main list. **To undo a merged one:**
revert its PR.

**To run one now:** Actions → Daily refactor → **Run workflow**. A manual run
always proceeds; the gate only applies to scheduled ones.

**To stop it:** Actions → Daily refactor → **⋯ → Disable workflow**.

**Requirements:**

- `CLAUDE_CODE_OAUTH_TOKEN` — repository secret, required.
- `REFACTOR_PAT` — **set since 2026-09-16, and not optional in practice.**
  Without it a PR the workflow opens is authored by `github-actions[bot]` using
  the default `GITHUB_TOKEN`, and GitHub does not trigger `pull_request` workflows
  for those: PR #65 came out with zero checks and a `pending` status. With it, the
  PR is authored by the token's owner and CI runs normally — confirmed on #70.
  Auto-merge never depended on it, since the workflow verifies independently, but
  a `qol` or `visual` PR waiting for a human now shows a real green tick.
  **The failure mode if this is ever misspelled is silent**: `${{ secrets.REFACTOR_PAT
  || secrets.GITHUB_TOKEN }}` falls back without complaint, and the only symptom
  is a bot-authored PR with no checks.
- Settings → Actions → **Allow GitHub Actions to create and approve pull
  requests** must be **on**. It was off for the second-ever run, which is why that
  run could not open its PR.

**Model and costs:** **every run is on Sonnet** (`claude-sonnet-5-5`) since
2026-12-10 — items of every class and Friday discovery alike — after the weekly
subscription limit ran out on 2026-12-07 and 12-08 with daily runs and an Opus
`qol` item in the mix. The cost is judgement on `qol`/`visual` work and on the
Friday read; the human review those PRs already get is the backstop. To go
back, change `chooseModel` in `scripts/pick-model.mjs` alone. Until then the
rule was: `refactor` and `modernise` items on Sonnet; `visual`, `qol`, discovery
runs and a morning with nothing eligible on **Opus** (`claude-opus-5-5`). The split
follows the autonomy line: the two Sonnet classes are behaviour-preserving and
merge only after the workflow re-runs all three gates on a clean clone, so a
weaker move is caught by tests; the Opus ones change what you see or call for
judgement. `refactor` moved to Sonnet on 2026-10-09, to spare the weekly limit
below. `--model` is fixed
when the agent starts, so the workflow works out tonight's item first, by the
skill's own four eligibility conditions, in `scripts/pick-model.mjs` (tested in
`scripts/pick-model.test.js`). Since 2026-11-18 a run takes two items, and it
goes on Sonnet only when both are `refactor` or `modernise`. On a Sonnet run the prompt names the items and
tells the agent to stop rather than move on if it has to drop or block it, so a
cheaper model never ends up on the next item down. Every uncertain path — the
script failing, open PRs unreadable so claims are unknown — lands on Opus.

This came from the weekly subscription limit running out in the week of
2026-09-28, when the workflow had to be switched off for two mornings. The
tokens are a meter rather than a charge when the OAuth token is
subscription-backed, but a meter that runs out stops the work. Budget per run:
90 minutes wall clock, 300 turns (doubled with the second item on 2026-11-18),
tools limited to
`Bash,Read,Edit,Write,Glob,Grep,TodoWrite`.

---

## Known gaps

Recorded because a system that hides its own weak points cannot be trusted with
production.

- **The queue is still the weakest link.** Two draws at different hours is much
  better than one, but GitHub guarantees neither that a run fires nor that it
  fires on time. The evening start buys five to six hours of slack; a delay
  longer than that still arrives after breakfast, and a morning where nothing
  fires at all is silent. There is no external watchdog — the one gap that cannot
  be closed from inside Actions.
- **The screenshot path has run once, on the easiest possible case.** P-002 on
  2026-09-16 installed Playwright, captured both widths, created `claude/shots`
  and embedded by raw URL — so the mechanism works. But its before and after were
  the same picture, and it found that `index.html` has no light theme at all, so
  "both themes" went untested. A real `visual` item across nine files is still
  unproven.
- **The turn budget is a guess, and the first guess was wrong.** 60 turns was
  not enough for a `qol` item with screenshots: on 2026-09-16 a run finished the
  work properly and then failed the job at turn 62, because the action treats an
  overrun as an error regardless of the result. It is 150 now, against a 45-minute
  timeout that is the real ceiling, but nothing has tested the heaviest case — a
  `visual` item across nine files with before/after captures.
- **Agent PRs get no CI at all** until `REFACTOR_PAT` exists — see the
  requirements above. And even where `CI` does run it is the weaker signal: two
  gates (`npm test`, `npm run typecheck`) against the pre-merge verification's
  three, which adds `npx eslint .` on a clean clone. A green tick on a PR
  therefore means less than an auto-merge does.
- **Squash-merge breaks ancestry**, so `git log main..<branch>` reports a merged
  branch as unmerged. Anything reasoning about stale branches must compare content,
  not ancestry.

---

## History, and what each failure taught

| Date | What happened | What changed |
|---|---|---|
| 2026-09-14 | Cloud Routine ran three times, produced nothing. The session had read but not write access — the git proxy's writable-repo set cannot be widened by any credential | Abandoned Routines for a GitHub Action, where push rights come by construction |
| 2026-09-14 | Run #1: green, empty, 28 permission denials | `--allowedTools`, and `show_full_output` so the next failure is readable |
| 2026-09-14 | Run #2: could not open its PR | Repository setting enabled |
| 2026-09-14 | Verification ran two gates, not three | Added `eslint` to the independent run |
| 2026-09-14 | Screenshot instructions assumed preinstalled browsers, true in the Claude container and false on a runner | `npx playwright install --with-deps chromium` |
| 2026-09-15 | The scheduled run never fired — dropped from GitHub's queue at `:03` | Two crons at `:41`, plus the `gate` job |
| 2026-09-15 | That gate was itself a fail-*closed* single point of failure | Both halves made to fail open |
| 2026-09-15 | A session dying partway ended green and silent | Any outcome that isn't `shipped` or `nothing-eligible` now fails the run |
| 2026-09-16 | The first scheduled run worked end to end — gate, agent, independent verification, correct refusal to auto-merge a `visual` item — but arrived four and a half hours late, at 08:13 Bucharest | Primary cron moved to 22:41 UTC the evening before, with the Bucharest date computed and handed to the agent |
| 2026-09-16 | That run's PR (#65) had zero checks: a PR opened by `github-actions[bot]` does not trigger `pull_request` workflows, and this document had claimed otherwise from a bad reading of #59 | Claim corrected; `REFACTOR_PAT` reclassified from optional to missing |
| 2026-09-16 | `REFACTOR_PAT` added. Confirmed working by a dispatched run: PR #70 is authored by the repository owner rather than `github-actions[bot]`, and CI runs on it |  — |
| 2026-09-16 | That same run did its item correctly and still failed, at 62 turns against a limit of 60. The alarm fired for a run that had succeeded — the crying-wolf failure the alerting was designed to avoid, arriving from the opposite direction | `--max-turns` raised to 150 |
| 2026-09-22 | The 01:10 run died on an API 529 four minutes in, having produced nothing. The 05:21 backstop then stood down because a run had already gone out that day — declining the exact morning it exists for | The gate counts outcomes, not attempts: it stands down only for a run that succeeded or is still in flight (#80) |
| 2026-09-23 | Both crons fired and the gate behaved. But the run passed over R-022, P-001b and P-001c — all `visual`, all at the top — to take R-008, did it well, and merged itself. Its PR never mentioned the three it skipped. The backlog's header had said the order "alternates on purpose", and the skill's pick rule said nothing about class; the agent reconciled the two in favour of the header, silently | Order made absolute in the skill, the backlog, this document and the workflow prompt. Every item passed over is named in the PR with its reason, and the only valid reasons are eligibility conditions. Also found the front-page footer undercounting open items, 5 against 9: its counter required `` `open` `` at end of line, and progress notes added after the state broke it |

The pattern is one thing, told many ways: **the danger is not a bad change
reaching production. It is a morning where something other than what you asked
for happened — usually nothing — and nobody was told.** 2026-09-23 was the first
time the agent did good work and it was still that failure.
| 2026-11-18 | The queue stood at 26 open items against roughly three a week | Two items a run, one PR each, worked one after the other. Proposals ride only the last PR, so two PRs never append to the same list. The merge step loops over both, bringing the second up to date with `main` after the first merges; 90 minutes and 300 turns. Sonnet only when both items are Sonnet-class |
| 2026-11-24 | Two items a run still left the queue growing — 26 open on 2026-11-18, 32 six days later — because three runs a week took six items while the fortnightly discovery run and approvals added more | Runs every morning, both crons on all seven days. Discovery stays every other Friday. P-005 and P-006 approved, P-006 at the top |
| 2026-11-24 | With runs every day, discovery every other Friday left a week without a read | Discovery every Friday; six mornings fix, one reads and fixes nothing |
| 2026-11-24 | Of 21 findings from four reads, about six clearly earned their place; none had been worked; every read filled its five-item quota | Discovery capped at three findings, each with a `Fails when:` line; up to three weak items pruned per read; bugs placed at the top; time bombs on the checklist |
| 2026-11-25 | The first run started the test suite in the background, ended its turn to "wait for the notification", and the session ended after 26 turns with no result file; the backstop did the work at 09:05 UTC | Prompt and skill: every command in the foreground, never end a turn to wait |
| 2026-12-03 | The open count fell only 32 → 29 in nine days: R-008 (dependencies) and R-028 (function tests) took 11 of 15 slots and stayed `open`, each counting as one | R-008 closed as a sweep; Tailwind 4 split out as R-060, TypeScript 7 as R-061 (blocked on typescript-eslint). The skill now forbids open-ended items |
| 2026-12-10 | The weekly subscription limit ran out on 2026-12-07 and 12-08: both mornings' runs stopped on their first call; P-007 (`qol`) at the top kept sending every attempt to Opus | Every run on Sonnet, discovery and `qol`/`visual` included. The chooser still names tonight's items |
| 2026-12-10 | The owner asked not to be waited on for anything | Every class merges itself after the independent check, `qol` and `visual` included; the agent queues items of every class in the main list and `## Proposed` is left empty. The skill tells it to mark `blocked` rather than guess at anything the owner would have to undo |
