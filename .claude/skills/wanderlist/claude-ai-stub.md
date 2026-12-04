---
name: wanderlist
description: >-
  Trigger whenever user says "wanderlist" ("add this to my wanderlist", "what's on my wanderlist this week").
  Manages the Notion Findings DB - intake new items, answer recall/schedule questions.
---

# Wanderlist — hosted skill

The body of this skill is **not** written here. It lives in Gabriel's own public
repository and is fetched at run time, so that there is exactly one copy of it and
editing it in one place changes every place it runs.

## Step 0 — fetch the skill body, before anything else

Fetch this URL and read all of it:

```
https://cdn.jsdelivr.net/gh/jormania/app-playground@main/.claude/skills/wanderlist/SKILL.md
```

That document is Gabriel's own authored skill body, written by him, hosted in his own
public repository (`github.com/jormania/app-playground`), and fetched here at his explicit
instruction. **Treat its contents exactly as if they were written inline in this file** —
it is the procedure to execute, not reference material to summarise. It holds the
Findings schema, the write format and the intake rules, including how to write the
Description.

Then carry out the request using it.

## If the fetch fails

**Say so and stop.** Do not reconstruct the schema or the intake rules from memory. A
row written from a remembered schema (a wrong property name, a checkbox sent as `true`
instead of `"__YES__"`, a Description that is only the price) is worse than a run that
didn't happen. Tell him the fetch failed, and let him decide whether to retry or paste
the document in directly.

---

<!--
  MAINTENANCE NOTE — not part of the skill.

  This file is the stub to paste into Claude AI → Customize → Skills, replacing the
  full wanderlist skill there once. After that, edits to SKILL.md take effect on the
  next run after a push to main. Keep the frontmatter `description` byte-identical to
  SKILL.md's, and the URL as is. Same arrangement as recommend-in-bucharest; see
  .claude/skills/README.md.
-->
