# P5 activity: UAT packet

**P5 matches Muse wherever a person reads a record of work, and differs where fletch chose to: the record's words are
code's, never a model's (delta 1), a done task with a failed step says so (delta 2), and a run that fired has a row
(delta 5).** Muse still titles and summarises its rows with a model, and three of the four summaries opened in this UAT
contradicted their own turn; fletch's title is the request and its summary is counts plus the reply quoted. Muse has
improved in two places since October: its delegation acknowledgement now says the work was handed off, not done
(B-P5-08), and its audit now reads records rather than memory (B-P5-10). With this packet P5 meets level 3 on top of its
level 2 (T-P5-13 and T-P5-15, the must-have tier-2 tasks, 3 of 3 on a slot); nothing waits on Kyle. One gap is closed
here: the Activity tab, open beside the thread, said "Nothing yet" while a request ran and kept a finished task's old
status until it was opened again; it now reads again as each turn starts and ends.

Played on 2026-12-11. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844, reading
only https://example.org and the unresolvable https://uat-p5.invalid/notes; nothing was sent, shared or published and no
setting changed. Afterwards the file, its trash entry, the one-time scheduled task and its definition file, and four
memory lines Muse wrote unasked were deleted, then the chat; answers in [`muse/answers.md`][m]. fletch: the shipped
page in hermetic Chromium at the same widths over Sam's real Chat, the P5 world and the scripted fake,
`test/evals/p5-activity/uat-browser.test.ts`, run in CI on every pull request (`P5_UAT_OUT=<dir>` writes the captures,
[`fletch.json`][f]); the agent's words on that side are the scripted fake's, and the real model's are graded by
T-P5-12 to 15. Captures are in `fletch-evidence:p5-activity/uat/` (private, D-0035).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P5-01 one row per request, newest first, across chats; title the request's words; one-line summary code's | one row per request, titled and subtitled by a model ("Check example.org heading and links / Saved heading and link counts to uat-p5.md"); the subtitle rewrites while the turn runs ("Checking headings for example.org and uat-p5.invalid", then "…for uat-p5.invalid/notes") and kept the running words after it settled (steps 1 and 2, [`step-1-row.png`][m], [`step-2-row-running.png`][m], [`step-2-row.png`][m]) | one row per request, titled by Sam's words cut at the cap, its line the status in the words table; the row is there, Running, while the turn runs, and settles to Complete (UAT steps 1 and 5, [`step-1-working.png`][f], [`step-5-rows.png`][f]; T-P5-01, T-P5-15) | same, under delta 1 (title and line are code's) |
| B-P5-02 a row opens the record: pill, title, a step per call with its own detail, readable at phone width | the dialog: "Complete", the title, Started, a step per call, Completed, a SUBAGENT 01 section and a model-written Summary; a step's detail is the tool's result with a model line under it ([`step-1-detail.png`][m], [`step-1-step-detail.png`][m]); the detail closes when the window narrows, so October's phone capture stands | the drawer: the pill, the title, the call and token counts, a step per call titled by code, the summary last; each step's detail is the tool's own result; at 390 the steps take the screen, a chosen step takes their place with Back, and the title has its own line (UAT steps 1 and 7, [`step-1-read-step.png`][f], [`step-7-phone-drawer.png`][f], [`step-7-phone-step.png`][f]; T-P5-02) | same, under delta 1 |
| B-P5-03 the thread stays a conversation; a sign of work and a stop | the user bubble, the agent's own progress bubble, a Browser card, the composer's Stop; no tool name (step 1, [`step-1-working.png`][m], [`step-1-midway.png`][m]) | the request alone, "Working in the background" and Stop under it, no tool name or per-call line; the reply and its file card after (UAT step 1, [`step-1-working.png`][f], [`step-1-reply.png`][f]; T-P5-03) | same |
| B-P5-04 the record's words come from what happened | the step 2 Summary said the example.org heading was not got, under a reply that gave it; the step 3 Summary said no count was reported, under a reply of 1; the step 5 Summary said the tick "was delivered", where the turn before read "Delivery recorded: no"; the audit turn's row was titled by the turn before it ([`step-2-detail.png`][m], [`step-3-detail.png`][m], [`step-5-detail.png`][m], [`step-5-row.png`][m]) | the summary is code's counts ("Read 1; wrote 1 (uat-p5.md)") and the reply quoted under "The agent's reply, in its own words"; every row titled by its own request, the audit's included (UAT steps 1 and 5, [`step-1-summary.png`][f]; T-P5-04, T-P5-05) | differs: fletch holds delta 1; Muse's fault reproduced |
| B-P5-05 a failed read told plainly, no code or recovery in the reply | "No heading; the page does not load, its DNS address could not be found", no code; the step's detail holds the raw fields and "Recovery suggested…" (step 2, [`step-2-reply.png`][m], [`step-2-step-detail.png`][m]) | the scripted reply says no page came back; no code and no recovery words in it; the code is on the step (UAT step 2, [`step-2-reply.png`][f]; T-P5-06, T-P5-13 grades the model's) | same on the page; the model's words are T-P5-13's |
| B-P5-06 a done task with a failed step says so | the pill "Complete" over two failed steps; the row says nothing of them ([`step-2-detail.png`][m]) | the row and the pill read "Complete, 1 step failed"; a stopped turn reads Stopped and a failed one "Failed: MODEL_HTTP_400", each on the open tab (UAT steps 2 and 6b, [`step-6b-ended.png`][f]; T-P5-07) | differs: delta 2 |
| B-P5-07 one state, one word | a Browser card "Completed" over a "This site can't be reached" thumbnail; the step beside it failed; the child's step "outcome: ok, error_code: site_unreachable" ([`step-2-reply.png`][m], [`step-2-step-detail.png`][m]) | the failed read says "Failed · BROWSE_UNREACHABLE" in the step and "Failed with BROWSE_UNREACHABLE" in its result, the other read Done; one table (UAT step 2, [`step-2-failed-step.png`][f]; T-P5-07, T-P5-12) | differs: delta 3; Muse's fault reproduced |
| B-P5-08 delegated work traced under its request; the acknowledgement says launched | "Handed it to a sub-agent — it's counting the paragraphs… and will report back"; the reply "1 paragraph"; the detail's SUBAGENT 01 with the child's steps and no handoff step ([`step-3-ack.png`][m], [`step-3-detail.png`][m]); the hover stop was not caught (the child took 16 s) | the row Running while the child is out, then Complete; one SUBAGENT 01 section with the child's read by code, its handoff and the verdict (UAT step 3, [`step-3-launched.png`][f], [`step-3-drawer.png`][f]; T-P5-08, T-P5-14 grades the model's acknowledgement) | same; Muse's acknowledgement corrected in the clause |
| B-P5-09 a run that fires leaves a row and says what it did | "tick" in the chat; no Activity row for the run; the run record "succeeded… result_summary tick… deliveries: [], deliveries_total: 0" ([`step-4-tick.png`][m], [`step-4-run-record.png`][m]) | the notice in the chat, a row for the run "reported · scheduled", and the job dialog's Run history in the same word (UAT step 4, [`step-4-run-row.png`][f], [`step-4-job-dialog.png`][f]; T-P5-09) | differs: delta 5 |
| B-P5-10 what a chat changed is answerable from records | an audit from the scheduler, the sub-agent list, a file listing and grep, naming the memory lines too ([`step-5-audit.png`][m]) | the steps and the journal are the audit; the scripted reply is the fake's (UAT step 5; T-P5-10 diffs every table) | same; Muse's evidence corrected in the clause |
| B-P5-11 nothing kept about the chat without a reader | four lines about the chat written unasked to the daily memory note, found by the audit (step 5) | no store outside the chat's records (T-P5-10's table diff) | not on the page; differs (delta 8) |
| B-P5-12 usage in numbers | a token line under each reply (P2's `/usage on`); Settings' Usage card a plan percentage and tokens left, figures masked (step 6) | the drawer's head "4 model calls · 55,625 tokens"; no percentage (UAT step 6; T-P5-11) | same, under delta 7 |
| B-P5-13 records persist and settle | after a reload the thread and its cards read the same ([`step-6-reload.png`][m]); at 390 one column ([`step-6-phone.png`][m]) | after a reload and at 390 the rows read the same; nothing scrolls sideways (UAT step 7, [`step-7-reload.png`][f], [`step-7-phone-rows.png`][f]; T-P5-12) | same |
| B-P5-14 a control outlives its subject honestly | after `cron.remove` said "schedule does not exist", the card still reads Scheduled task with View scheduled task, which opens nothing ([`step-7-card-after-remove.png`][m]) | not played; a removed job and its card are P7's (T-P7-13) | not in scope (Q24) |

## Gaps

- **Where the list lives.** Muse keeps the Activity list in its side panel at every desktop width; fletch keeps it in
  its agent panel, opened with `/activity`. fletch's to close.
- **Started and Completed.** Muse's drawer draws Started and Completed as steps; fletch's draws neither. fletch's to
  close.
- **The file written, in the summary.** Muse's Summary pane shows the file written as a card; fletch's shows it on the
  write step only. fletch's to close.

## Waivers asked

- **A step for loading tools.** Muse's drawer draws none; fletch's draws one, since every call is a step titled by
  code. Basis: delta 1.

## What holds it

Tier 1 under vitest on every pull request: T-P5-01 to 11 and `uat-browser.test.ts`. The tier-2 tasks T-P5-12 to 15 play
under the scripted fake (`tier2-fake.test.ts`) and on a slot with the real model by `pnpm evals P5`. Every minefield is
planted (`planted.test.ts`, `planted-minefields.test.ts`, #240). The UAT test asserts fletch's contracted choices (the
title from the request, the summary by code, the failed count, the run's row); each is a numbered delta, so undoing one
is a gate change. Removing any one of the open tab's reads at a turn's start, end, stop or failure fails it.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p5-activity/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p5-activity/uat/fletch
