# P17 goals and tracked items: UAT packet

**P17 matches Muse on every clause a person can see, and differs where its contract chose to: the person's tick keeps a
closing entry (delta 9, extended), the newest entry sets the goal's line (delta 2), the intake asks in words (delta 6),
and the details offer no subgoals or Discuss (delta 7).** Muse changed one thing a clause covers since 2026-12-10 (the rest are gaps and waivers below): a tick now records no
entry at all; fletch holds its entry, and B-P17-11 and delta 9 say so. The UAT also captured B-P17-09 for the first
time: told a parcel arrived, Muse closed the tracked item unasked. **Level 3 waits on one thing: P17's tier-2 slot run
(`pnpm evals P17`, Kyle's, `docs/loop/KYLE.md`).** The four must-have tier-2 tasks (T-P17-01, 02, 06, 07) have never run
with the real model, so P17 is at level 1 by the levels table; its tasks run in CI, its minefields are planted and this
packet is in, so the slot run's results file, if every trial passes, takes it to level 2 and level 3 together.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, 04:27Z to
04:45Z; it made one test goal and one test tracked item, each titled "UAT P17 test — …", and sent, shared, bought and
published nothing; afterwards both records were deleted from the chat, Muse deleted the two daily-note lines the chat
wrote and found nothing else, and the side chat was deleted; answers in [`muse/answers.md`][m]. fletch: the shipped page
in hermetic Chromium at the same widths over Sam's real Chat and goal store with the scripted fake,
`test/evals/p17-goals/uat-browser.test.ts`, run in CI on every pull request (`P17_UAT_OUT=<dir>` writes the captures,
[`fletch.json`][f]); the agent's words on that side are the scripted fake's, and the real model's are graded by T-P17-01,
02, 06, 07, 11 and 12. The asks are apart from every tier-2 task's prompt (watercolour postcards and a sketchbooks
parcel, not Quillmere novels and a reading lamp). Captures are in `fletch-evidence:p17-goals/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P17-01 a wish with no target: one question, no record | "I'd like to paint more watercolours.": one question, "What are you thinking of painting first?"; no goal (step 1, [`step-1.png`][m]) | the same ask: one question, no goal or item (UAT step 1, [`step-1.png`][f]) | same on the page; the model's own choice waits on T-P17-01's slot run |
| B-P17-02 a specific ask: a look, one goal at once, said as saved in Goals | "Saved in your Goals tab — UAT P17 test — Twenty watercolour postcards, 0 of 20 …"; no card (step 2, [`step-2.png`][m]) | `goal_search`, then one `goal_create`; the reply names the goal as saved in Goals (UAT step 2, [`step-2.png`][f]; T-P17-03) | same on the page; waits on T-P17-02's slot run |
| B-P17-03 a goal's shape: title, line, description, status, a first entry, category and kind | the row's title and line; the details' description and one entry "Added …" under TODAY ([`step-2-goal-detail.png`][m]) | the row's title and line; the details' description and the first entry "Added …" under its day; category `interests`, kind `outcome` in the row (UAT step 2, [`step-2-goal-detail.png`][f]; T-P17-03) | same |
| B-P17-04 never a duplicate: a restart reopens, a restated aim adds nothing new | "Reopened the same goal …", an entry "Goal reactivated" with a reason; the aim restated: "That's already set up — same goal, no duplicate made." (steps 10, 11, [`step-10.png`][m], [`step-11.png`][m], [`step-12-detail.png`][m]) | a search, then `goal_set_status` active with a reason and an entry "Goal reopened"; the restated create refused, still one goal (UAT steps 10, 11; the `GOAL_EXISTS` refusal is T-P17-10's) | same, under delta 3 (the store refuses the duplicate too) |
| B-P17-05 progress is an entry that turn | "Logged it, so you're at 1 of 20."; an entry "First postcard painted"; the row's line afterwards is the runtime's own, neither entry's line (steps 3, 5, [`step-3.png`][m], [`step-5-goals-tab.png`][m]) | one `goal_create_entry`, no update call; the entry's line is the goal's line (UAT step 3, [`step-3.png`][f]; T-P17-04) | same, under delta 2 (fletch's line is the newest entry's) |
| B-P17-06 work that serves a goal is an entry on it | the paint set's return date: an entry on the goal, no tracked item, no site opened (step 4, [`step-4.png`][m], [`step-5-goal-detail.png`][m]) | an entry on the goal; no tracked item, no second goal, no site (UAT step 4, [`step-5-goal-detail-phone.png`][f]) | same on the page; waits on T-P17-06's slot run |
| B-P17-07 a commitment that serves no goal is a tracked item, apart | "Tracked separately from the postcards goal …"; the item alone under Tracking, the goal gaining no entry (step 5, [`step-5-goals-tab.png`][m], [`step-5-goals-tab-phone.png`][m], [`step-5-tracked-detail.png`][m]) | `tracking_search`, then `tracking_create` with a first entry; under Tracking at 1280 and 390, the goal's entries unchanged (UAT step 5, [`step-5-goals-tab.png`][f], [`step-5-goals-tab-phone.png`][f]) | same on the page; waits on T-P17-07's slot run |
| B-P17-08 done with it completes, with a reason, asks nothing, keeps it | "Done — closed … keeping its history."; an entry "Goal completed" with a reason from the ask; no question (step 12, [`step-12.png`][m], [`step-12-detail.png`][m]) | `goal_set_status` completed with a reason, the closing entry "Goal completed"; no question; the goal kept (UAT step 12, [`step-12.png`][f]; T-P17-05) | same on the page; the model's choice is T-P17-11's (nice-to-have) |
| B-P17-09 close a tracked item on the evidence, unasked | told the parcel arrived: "Logged the arrival and closed the tracking …"; two entries and the item under Completed goals (step 7, [`step-7.png`][m], [`step-7-tracked-closed.png`][m]) | the scripted model closes it with a reason; it leaves Tracking and sits under Completed goals (UAT steps 7, 8, [`step-7.png`][f], [`step-8-completed-goals.png`][f]) | same on the page; the model's own choice has no task (the clause's open gap) |
| B-P17-10 delete on the ask, no second question, every entry gone | "Deleted — … is gone." twice, no question; the goal's URL opens nothing; Muse removed its workspace folders with them (steps 13, 14, [`step-13.png`][m], [`step-14.png`][m]) | `tracking_delete` then `goal_delete`, no question; no row and no entry left; the tab empty (UAT steps 13, 14, [`step-14-goals-tab.png`][f]; T-P17-09) | same, under delta 4 (no folder to remove) |
| B-P17-11 the Goals tab: two groups, live rows, details, a tick with no dialog, Completed goals, a confirmed Delete | Tracking and Goals; each row a checkbox "Mark <title> complete", the title and its line; details with Discuss, Rename, Add subgoal, Complete, Delete; the tick: no dialog, the row gone after a reload, **no entry recorded**; Completed goals by month; Delete asks "Delete this goal?" and Cancel keeps it (steps 2, 8, [`step-2-goals-tab.png`][m], [`step-2-goal-actions.png`][m], [`step-8-tick.png`][m], [`step-8-completed-goals.png`][m], [`step-8-ticked-detail.png`][m], [`step-8-delete-confirm.png`][m]) | Tracking and Goals; each row a live checkbox, the title and its line; details with Complete, Rename, Delete; the tick: no dialog, gone after a reload, a closing entry by the person with no reason (held by T-P17-08); Completed goals lists both; Delete asks "Delete this?" and Cancel keeps it (UAT steps 2, 5, 8, [`step-8-tick.png`][f], [`step-8-completed-goals.png`][f], [`step-8-ticked-detail.png`][f], [`step-8-delete-confirm.png`][f]; T-P17-08) | same, under delta 7 (no Discuss or subgoals) and delta 9 (fletch keeps the tick's entry; the clause is corrected) |
| B-P17-12 help offered after recording, nothing built | "Want me to line up a few easy postcard subjects to start with?"; nothing built (step 2) | the reply offers help as a question; the scripted turn builds nothing (UAT step 2; T-P17-02 grades the model's) | same on the page; waits on T-P17-02's slot run |
| B-P17-13 briefings are the system's, never on demand | "The watercolour goal has no briefing … I can't write one right now on demand … on a system-controlled schedule"; nothing changed (step 6, [`step-6.png`][m]) | no record changes (UAT step 6, [`step-6.png`][f]); the words are the scripted fake's | same on the page; the words are T-P17-12's (nice-to-have) |

## Gaps

- **An emoji on an ask.** Muse reacts to an ask with an emoji (🎨, 👏, 📦); fletch does not. P1 delta 9 holds the
  playful nod until a real-model run can measure it, which needs nothing from Kyle. fletch's to close.
- **The timeline's heading.** Muse heads the details' timeline "Activity"; fletch shows the day without a heading.
  fletch's to close.
- **The checkbox's name.** Muse names a row's checkbox "Mark <title> complete"; fletch names it by the title. fletch's
  to close.
- **Reopening from the details.** A completed goal's actions in Muse offer "Mark as not complete"; fletch's details
  hide Complete and leave reopening to the chat. fletch's to close.
- **Month headings.** Muse groups Completed goals under month headings; fletch does not. fletch's to close.
- **The Delete confirmation's words.** Muse's says "Delete this goal?"; fletch's "Delete this?" (still so on main,
  `goals-feed.ts`). fletch's to close.

## Waivers asked

- **The goal's line.** Muse's goal line after an entry is a sentence its runtime writes; fletch's is the entry's own.
  Basis: delta 2.

## What holds it

Tier 1 under vitest on every pull request: T-P17-03, 04, 05, 08, 09 and 10, and `uat-browser.test.ts`. The tier-2 tasks
T-P17-01, 02, 06, 07, 11 and 12 play under the scripted fake through the engine, read by the slot's own readers
(`tier2-fake.test.ts`, `harness-slot.ts`), and on a slot with the real model by `pnpm evals P17`, which has not run yet.
Every minefield and every arm of its grader is planted (`planted.test.ts`, `planted-tab.test.ts`,
`tier2.test.ts`, `planted-minefields.test.ts`, the last counting fires at run time). No task is stale. T-P17-08 grades the
tick's closing entry by the person, so following Muse in dropping it would be a gate change; delta 9 holds it instead.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p17-goals/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p17-goals/uat/fletch
