# Integration roadmap

Ideas for joining the apps up further, kept here for later. The owner looked at them on 2026-12-23
and chose **not now**: nothing below is started, and none of it belongs in the daily refactor.
What was done instead that day (one app start, one worker core, notices, the settings order,
`joins`) is in [`src/shared/CLAUDE.md`](src/shared/CLAUDE.md).

## 1. One Notion connection, managed in the Cabinet

**Now.** Thirteen apps each keep a Notion token of their own, and about two dozen database links
between them. The Findings database alone is entered three times (Wanderlist, Radar-B, Marquee). A
new phone, or a token renewed, means going through every app's Settings.

**The idea.** Do for Notion what [`claudeKey.ts`](src/shared/claudeKey.ts) did for Claude: the
connection is added, tested and replaced in the Cabinet; an app uses it unless it has one of its own.
Databases stay each app's choice, except those several apps share.

**The catches.**
- Notion shares databases with an *integration*, so one token must be given every database any app
  uses. A leaked token then opens all of them, where today it opens one app's.
- [`src/shared/CLAUDE.md`](src/shared/CLAUDE.md) says each app keeps its own token and databases.
  Whether that was a security choice or just how things stood is the owner's to say, and comes first.
- Disconnecting one app must not disconnect the rest, and the queues that wait offline (Loom, Silva,
  the Journal, Wanderlist, WhereItWent, Sol Odyssey) must never send to a different workspace.
- Whatever runs on the server (`api/`, the nightly jobs) has its own environment token and stays apart.

## 2. "Today" in the Cabinet

**Now.** The Cabinet opens apps; it doesn't say what is waiting in them.

**The idea.** One page with a line per app that has something to say today: a concert tonight, a bill
in three days, the delight not yet written, this week's programme. Each app writes a small brief on
the device when it runs, as Radar-B, Marquee and Wanderlist already do for one another in
[`src/city/ledger.js`](src/city/ledger.js), and as the reminder snapshots do for the workers. The
Cabinet only reads them, and calls neither Notion nor Claude.

**The catches.**
- A brief is as old as the app's last opening, so each needs an "as of", and has to go quiet once old.
- It has to stay short. A dashboard of fifteen apps is a chore, not a help.
- `joins` in [`src/apps-registry.js`](src/apps-registry.js) is the place to say which apps write one.

## 3. From one app to the next

**Now.** Radar-B, Marquee and Wanderlist hand each other the day, the kind and the event
([`src/city/handoff.js`](src/city/handoff.js)). Nothing else does.

**The idea.** Four more, each useful on its own, in this order of worth:
- Wanderlist → **The Long Listen**: a concert on the list becomes "prepare for this concert".
- Wanderlist → **Journal of Delights**: an outing marked attended starts an entry with its name and day.
- Any app → **Loom**: "put this in my week", through the `?add=` link Loom already reads.
- **Wanderlist as a share target**, as Loom and Silva are, so a link shared from the phone lands there.

**The catches.** Every one is a link that opens the other app with a draft to confirm, never a write
into its data. An installed app opens another in a browser view, out of its own scope, which is worth
trying on the phone before building more than one.
