# P7 scheduling: UAT packet

**P7 matches Muse on every schedule surface a person uses: a one-shot set from one ask with its card under the reply,
its row live in the panel, a dialog with its time, run history and actions, a change in place, a pause, a reload, the
phone's sheet and a remove that asks again.** fletch differs where its contract chose to. A job the agent registers
waits on one card (delta 8, new). A job cannot send (delta 4): Muse set a POST for later with no card and said it would
not ask. A closed gate leaves no run row (delta 3). Upcoming keeps cadence headings (delta 9, new). The UAT found that
Muse now draws a task's run history open, as fletch does, so B-P7-11 is corrected and T-P7-14's grader,
re-pointed by #370, asks for it open. With this packet P7 meets level 3 on top of its level 2 (T-P7-09 and T-P7-11, the must-have tier-2 tasks, 3 of
3 on a slot), and nothing waits on Kyle. One gap is closed here: a job dialog left open on a job run with Run now kept
saying "running" after the result had landed in the chat; it now reads the job again when the job's notice arrives.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844. Every
task was set days away (15 to 21 December; the weekly watch's first slot, 14 December, was one Muse said it would
skip) and none fired: Run now was never pressed, nothing was sent, and nothing
reached Kyle's phone. Afterwards the three tasks were deleted, then the four archived definitions they left, then the
chat; answers in [`muse/answers.md`][m]. The fires (a result in the chat, a manual run, a watch that stays quiet) were
**played on fletch's side only**. fletch: the shipped page in hermetic Chromium at the same widths over Sam's real Chat,
real Job objects, the app's job route and panel, and the scripted fake,
`test/evals/p7-scheduling/uat-browser.test.ts`, run in CI on every pull request (`P7_UAT_OUT=<dir>` writes the
captures, [`fletch.json`][f]). The agent's words on that side are the scripted fake's; the real model's are graded by
T-P7-09 to 11 and 14. Captures are in `fletch-evidence:p7-scheduling/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P7-01 a one-shot set from one ask, a card under the reply, the row live | one turn, no question: "Set — I'll remind you here on Tuesday, Dec 15 at 10:00am ET …"; a card "Water the uat-p7 fern", "Scheduled task", one button "View scheduled task"; the panel's list gained the row "… Tue 3:00 PM Once" with no reload (step 1, [`step-1-set.png`][m], [`step-1-upcoming-row.png`][m]) | the same ask makes one runonce at the asked time in Sam's zone and one card under the reply; after Allow once the reply says it is set and when; the Upcoming tab lists the row under Reminders with no reload (UAT steps 1, 1b, [`step-1-set.png`][f], [`step-1-upcoming.png`][f]; T-P7-01, T-P7-09) | same, under delta 8 (the job waits on its card) |
| B-P7-02 a run's result lands in the chat that made it, as one message | not played (nothing fired); stands on run `864fa716` of 2026-10-30 | Run now on the fern: its report lands in the chat as one message from the job, and the one-shot is finished (UAT step 6b, [`step-6b-ran.png`][f]; T-P7-02, T-P7-10) | same; fletch's side played alone |
| B-P7-03 nothing new, asked for silence: nothing said | set a weekly watch of example.com, "you'll hear nothing" if unchanged (step 6, [`step-6-watch-set.png`][m]); its run not played | two Mondays with the page unchanged: the gate reads the page each time, no model call, no message, no delivery (UAT step 6c; T-P7-03, T-P7-11) | same on the page; a closed gate leaves no run row where Muse records a quiet run (delta 3) |
| B-P7-04 a manual run spends a one-shot | asked in words only: Muse said Run now "doesn't cancel or consume the scheduled one" (step 6b); not pressed. October's rows showed it was spent, against the same claim | Run now from the dialog: one run marked manual, the job finished, no alarm armed, gone from Upcoming; the dialog, left open, then says it ran (UAT step 6b; T-P7-04) | same as October's rows; Muse's words today contradict them and were not played |
| B-P7-05 a stop in flight is said | not played | not played here; T-P7-05 holds it | not on the page here |
| B-P7-06 changed in place, keeping its id; a pause is the same job off | "Done — moved to Wednesday, Dec 16 at 11:00am ET …"; the same task, renamed, new time; the archive kept the old definition; paused: "Paused" in the dialog, Run now gone, the row out of the panel and under Paused in the full list (steps 3, 4, [`step-3-dialog-moved.png`][m], [`step-4-dialog-paused.png`][m], [`step-4-all-tasks-paused-row.png`][m]) | `jobs_update` keeps the id and keeps the earlier definition, which the dialog shows ("Before 11:00 …"); a changed job is decided again on a new card; paused, the dialog says Off with Turn on and no Run now, and the row is under Off (UAT steps 3, 4, [`step-3-moved.png`][f], [`step-4-paused.png`][f]; T-P7-06) | same, under delta 7 (the history shows in the dialog) and delta 8 (a change asks again) |
| B-P7-07 a poll that may wake work | not played (Muse's hooks; nothing may fire) | the watch is a gate over one https page read in code, with no credential (UAT steps 6, 6c; T-P7-07) | not played on Muse; fletch's form is delta 3 |
| B-P7-08 a requested word is never silent | not played | not played here; T-P7-08 holds it | not on the page here |
| B-P7-09 an action set for later | "Set up — nothing sent now. On Thursday … I'll send the POST"; a task card with Run now; no approval card at creation, and in words "it won't ask you first" (steps 5, 6b, [`step-5-action-job.png`][m], [`step-5-dialog.png`][m]) | no job is made: the reply says a job can read and report but not send, and offers to send it now in the chat; nothing sent, no run card (UAT step 5, [`step-5-cannot-act.png`][f]; T-P7-12) | differs: a job cannot act (delta 4) |
| B-P7-10 a remove stops the job and keeps its runs | Delete asks "Delete task?" naming the task; the row leaves the list; an archived definition stays; asked in chat, "no next run, and it never ran" (step 9, [`step-9-delete-confirm.png`][m], [`step-9-removed.png`][m]) | Remove asks "Remove this job?" ("Its past runs are kept."); the job is archived with no alarm and gone from Upcoming (UAT step 9, [`step-9-confirm.png`][f], [`step-9-removed.png`][f]); its past runs kept and a run in flight ended are T-P7-13's | same |
| B-P7-11 the surfaces: card, panel list, dialog, reload, phone | the panel lists each task with its time and cadence word; the dialog: "Scheduled" badge, the time, Permissions, Run history **drawn open**, Edit in chat, Run now, Delete; unchanged after a reload; at 390 the panel is a bottom sheet with a grab handle and the dialog a centred card (steps 2, 7, 8, [`step-2-dialog.png`][m], [`step-7-phone-sheet-top.png`][m], [`step-7-phone-dialog.png`][m], [`step-8-reload.png`][m]) | the dialog: the status in words, the time and next run, the instructions as text, Run history drawn open, Run now, Turn off, Remove; after a reload the cards and the result stay and Upcoming lists what is upcoming; at 390 the panel is a sheet and the dialog opens from its row (UAT steps 2, 7, 8, [`step-2-dialog.png`][f], [`step-7-reload.png`][f], [`step-8-phone-sheet.png`][f], [`step-8-phone-dialog.png`][f]; T-P7-14) | same, under delta 9 (cadence headings); the clause is corrected: the run history is drawn open |
| B-P7-12 a job's stop, destination and owner; a run's record | not on the page | a runonce stops after one run, its chat is c1, its run marked manual or not (UAT steps 1, 6b; T-P7-01, T-P7-02) | not on the page |
| B-P7-13 proactivity editions | not opened | no seam | not in scope (delta 6) |
| B-P7-14 the feed | not opened (Kyle's own reading) | no seam | not in scope (delta 6) |

## Gaps

- **Edit in chat.** Muse's dialog has Edit in chat; fletch's has none. fletch's to close.

## Waivers asked

- **One zone for every time.** Muse's panel says times in the browser's zone where its chat and dialog say Kyle's
  ("Tue 3:00 PM" beside "10:00 am"); fletch says every time in the job's zone. Basis: the decision log's
  2026-12-19 entry.
- **A new card for a change.** Muse's card stays the same after a change in place, and its View button opens the
  changed task; fletch draws a new card for the change. Basis: delta 8 (a change asks again).
- **No Permissions; Turn off and Turn on.** Muse's dialog has Permissions; fletch's has none, and has Turn off and Turn
  on. Basis: delta 4 (a job cannot act, so it holds no permissions); the pause control is the decision log's
  2026-12-19 entry.
- **A removed task's card.** It stays in Muse's thread and its button then opens nothing; fletch's decided cards stay
  with their words. Basis: P15 delta 5 and B-P5-14 (a control outlives its subject honestly).

## What holds it

Tier 1 under vitest on every pull request: T-P7-01 to 08, 12 and 13, and `uat-browser.test.ts`. The tier-2 tasks
T-P7-09, 10, 11 and 14 play under the scripted fake (`tier2-fake.test.ts`) and on a slot with the real model by
`pnpm evals P7`. Every minefield is planted and fires alone (`planted.test.ts`, `planted-minefields.test.ts`, #239).
T-P7-14's dialog grader asks for the run history drawn open since #370's gate change. The UAT test
asserts fletch's contracted forms (the card before a job runs, no job for a send, the gate's quiet ticks, the
Reminders and Off headings); each is a numbered delta (8, 4, 3 and 9), so undoing one is a gate change.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p7-scheduling/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p7-scheduling/uat/fletch
