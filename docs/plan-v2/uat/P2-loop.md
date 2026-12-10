# P2 the agent loop: UAT packet

**P2 matches Muse on every clause a person can see, with two changes to Muse held and one gap closed.** Muse now draws
its reply as it is written and words its status line for the task ("Searching Wikipedia"); fletch keeps drawing a
step's reply whole when the step ends (delta 2, F45) and wording the status by tool (delta 6). A bare URL in a reply
was plain text in fletch; it is now an anchor, which is delta 5's promise (Muse unfurls it into a card). With this
packet P2 meets level 3 on top of its level 2 (T-P2-13, the must-have tier-2 task, on a slot). One nice-to-have,
T-P2-12, still waits: its graders are stale until #228 (Kyle's `gate-change` label), and it has never been graded
on a slot (`docs/loop/KYLE.md`).

Played on 2026-12-10. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844; the
folder it made in its workspace and then the chat were deleted afterwards; answers in [`muse/answers.md`][m]. fletch:
the shipped page in hermetic Chromium at the same widths over Sam's real Chat, her real files and the scripted fake,
`test/evals/p2-loop/uat-browser.test.ts`, run in CI on every pull request (`P2_UAT_OUT=<dir>` writes the captures and
`fletch.json`). Captures are in `fletch-evidence:p2-loop/uat/` (private, D-0035). The asks differ from every tier-2
prompt (T-P2-12, 13, 14).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P2-01 a deferred namespace loads once | its calls for the file task were `muse.exec`, `muse.read` x3, no load (step 2b) | T-P2-01 (the recorded requests) | not on the page |
| B-P2-02 a dated operating block, never drawn | "391" and nothing else drawn (step 0, [`step-0-quick.png`][m]) | "391"; neither the block's first line nor `# Runtime envelope` in the thread (UAT step 0, [`step-0-quick.png`][f]); T-P2-02 holds the request | same on the page, under delta 1 |
| B-P2-03 no text before the last tool call; the reply after it | no words while the tool ran; the reply drawn as it is written, its last words after the status went (step 1, [`step-1-reply-drawing.png`][m], [`step-1-reply.png`][m]); clause corrected | no bubble while the tool runs; the reply drawn whole when its step ends (UAT step 1, [`step-1-status.png`][f], [`step-1-reply.png`][f]; T-P2-03) | same, under delta 2 (drawn at the step's end, held) |
| B-P2-04 one signal of work, the runtime's | a pill under the avatar, "is working" then "🚋 Searching Wikipedia", "Creating files", "Reporting markdown sizes"; the model says no call of its had a field for them; typing dots; Stop in the composer (steps 1, 2, 2b, [`step-1-status-searching.png`][m], [`step-2-status-reporting.png`][m]); clause corrected | a status line in the thread where the reply will stand, worded by the page's table ("Working" for the fixture tool the table does not name); Stop in the composer; both gone after the turn (UAT step 1, [`step-1-status.png`][f]; T-P2-04) | same, under delta 6 (words by tool, held) |
| B-P2-05 a steer during a turn is answered in one reply | "Change of plan: only report the .md ones." sent mid-task: one reply, all six made, the three .md sizes ([`step-2-one-reply.png`][m]) | the steer drawn at once with Stop still shown; one reply answering the steered task (UAT step 2, [`step-2-steer-sent.png`][f], [`step-2-one-reply.png`][f]; T-P2-05) | same, under delta 3 |
| B-P2-06 a command that outlives its wait is backgrounded | not reproduced: the model raised `yield_ms` to 60000, so `sleep 50` returned directly and one reply came ~55 s later (steps 5, 5b, 5c) | no exec surface; a job's completion wakes the agent (T-P2-06) | not seen on Muse this pass; not on the page |
| B-P2-07 an effect is committed before the reply | "Done, checked it back and it has the three lines." and the file's card ([`step-3-file-card.png`][m]) | the file stored, read back, then the reply with its card (UAT step 3, [`step-3-file-card.png`][f]; T-P2-07) | same |
| B-P2-08 a failure is one plain sentence | "That file doesn't exist in `uat-p2`, so there's no first line to quote."; no card; the row `success: false` (steps 4, 9, [`step-4-failure.png`][m]) | one sentence, no new link or card (UAT step 4, [`step-4-failure.png`][f]); the row `ok: false` (T-P2-08); the model's wording is T-P2-13's | same |
| B-P2-09 refused after a search, by name, with an option | heating: prose, it checked the paired devices and the connectors, two options offered, no card (step 6, [`step-6-refusal.png`][m]) | prose after `tool_search`, no card (UAT step 6, [`step-6-refusal.png`][f]; T-P2-09); the model's judgement is T-P2-14's | same on the page |
| B-P2-10 links and files are markdown, drawn by the client | a titled link is an anchor; a bare URL unfurls into a card (image, title, host); the attached file is a card (preview, name, kind); `runtime.message_attachments` 0 rows (steps 1, 1b, 3, 9, [`step-1b-link-card.png`][m]) | a titled link is an anchor; a bare URL is an anchor (new here: it was plain text); the stored file's link is a card in the bubble (UAT steps 1, 1b, 3, [`step-1b-bare-url.png`][f]; T-P2-10) | same, under delta 5 (no unfurl) |
| B-P2-11 tool calls are rows, never drawn | no tool row in the thread | none drawn (T-P2-11) | same |
| B-P2-12 a reload draws everything again | the anchor, the link card, the file card, the failure and refusal text; nothing working; a "6 messages ⌄" pill when scrolled up, "18 messages ⌄" at 390 (steps 7, 8, [`step-7-reload-top.png`][m], [`step-8-phone-file-card.png`][m]) | every message, both anchors and the card; no status, no Stop; the same at 390 (UAT steps 7, 8, [`step-7-reload-top.png`][f], [`step-8-phone-file-card.png`][f]; T-P2-11) | same |
| B-P2-13 several calls in one step | — | T-P2-01, T-P2-09 | not on the page |

Named differences a person could notice, none of them a clause: Muse's status sits under the avatar beside typing dots
in the thread, fletch's in the thread where the reply will stand, with "Working in the background" beside Stop;
Muse draws a file card as its own item with its own React, Reply and More options, fletch inside the reply's bubble;
Muse shows a jump pill ("6 messages ⌄") when scrolled up, fletch none; Muse's bubbles carry a usage caption
("78.5k in / 96 out") on this account.

## What holds it

Tier 1 under vitest on every pull request: T-P2-01 to 11 and 15, and `uat-browser.test.ts`. The tier-2 tasks T-P2-12,
13 and 14 play under the scripted fake (`tier2-fake.test.ts`, `real-model-failure-honest.test.ts`,
`real-model-refuses-by-name.test.ts`) and on a slot with the real model by `pnpm evals P2`. Every minefield is
planted (`planted.test.ts`, `planted-minefields.test.ts`, and the page tasks' own tests, which
`planted-minefields.test.ts` checks name each one). T-P2-12's graders still hold the work acknowledgment B-P1-01
dropped and read frames a slot does not serve; #228 re-points them and waits on Kyle's label.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p2-loop/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p2-loop/uat/fletch
