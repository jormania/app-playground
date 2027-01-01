# Integration roadmap

Ideas for joining the apps up further, kept here for later. The owner looked at them on 2026-12-23
and chose **not now**; the first was then asked for and built the same day. Nothing else below is started, and none of it belongs in the daily refactor.
What was done instead that day (one app start, one worker core, notices, the settings order,
`joins`) is in [`src/shared/CLAUDE.md`](src/shared/CLAUDE.md).

## 1. One Notion connection, managed in the Cabinet: done

Built on 2026-12-23 at the owner's ask, with a token of its own still possible in every app. How it
works is in [`CABINET.md`](CABINET.md), "All my apps". The server's tokens on Vercel stay apart.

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
([`src/city/handoff.js`](src/city/handoff.js)). Marginalia hands a passage to **Silva** and a book to get to **Loom**, and takes a
shared book itself (2026-12-29, [`MARGINALIA.md`](MARGINALIA.md)). Liner Notes, Marginalia and **End Credits**
show, on the page of an album, a book or a film, what goes by the same name in the other two, as links ([`src/collection/kin.ts`](src/collection/kin.ts), 2027-01-01). Nothing else does.

**The idea.** Four more, each useful on its own, in this order of worth:
- Wanderlist → **The Long Listen**: a concert on the list becomes "prepare for this concert".
- Wanderlist → **Journal of Delights**: an outing marked attended starts an entry with its name and day.
- Any app → **Loom**: "put this in my week", through the `?add=` link Loom already reads.
- **Wanderlist as a share target**, as Loom and Silva are, so a link shared from the phone lands there.

**The catches.** Every one is a link that opens the other app with a draft to confirm, never a write
into its data. An installed app opens another in a browser view, out of its own scope, which is worth
trying on the phone before building more than one.
