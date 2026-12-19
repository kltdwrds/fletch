# P2 the agent loop: UAT packet

**P2 matches Muse on every clause a person can see but B-P2-12, 16, 17 and 18, with three differences held and one gap
closed.** Muse now draws its reply as it is written and words its status line for the task ("Searching Wikipedia");
fletch keeps drawing a step's reply whole when the step ends (delta 2, F45) and wording the status by tool (delta 6).
After a /compact, Muse keeps drawing every message; fletch leaves the compacted ones out the next time it draws the
thread from history, which happens on a reload, a reconnect, and whenever the message box or the window takes focus, and
its agent cannot read them back (delta 9, held). A bare URL in a reply was plain text in fletch; it is now an anchor,
which is delta 5's promise (Muse unfurls it into a card). With this packet P2 meets level 3 on top of its level 2
(T-P2-13, the must-have tier-2 task, 3 of 3 on a slot; level 2 on 2026-11-07 on Q16's default, `SCORECARD.md`, after the
contract's own scorecard row that still reads 1). Level 3 asks for the comparison, not for no differences: the UAT
README files a difference fletch holds as a numbered delta in the contract and a log line, and each "differs" row here
is one (deltas 9 and 12, logged), so those rows are fletch's choices on the record. #228 (merged 2026-12-14) re-pointed
two tasks: T-P2-03, a tier-1 must-have whose third grader now fails a 👍 before its words, and the nice-to-have
T-P2-12, which now reads entries a slot serves and has not yet been graded on one.

Played on 2026-12-10. Muse: one throwaway side chat on Kyle's account in Chrome, at 1280 x 800 and 390 x 844; the folder
it made in its workspace and then the chat were deleted afterwards; answers in [`muse/answers.md`][m]. The slash
commands (B-P2-14 to 21) were played the same morning in another throwaway side chat, also deleted, under scenario
S-P2-02 ([`p2-slash-commands-2026-12-10`][s]). fletch: the shipped page in hermetic Chromium at the same widths over
Sam's real Chat, her real files and the scripted fake, `test/evals/p2-loop/uat-browser.test.ts`, whose second test
replays the slash steps; it runs in CI on every pull request (`P2_UAT_OUT=<dir>` writes the captures, `fletch.json` and
`fletch-slash.json`). The thirteen bare-URL shapes play in `test/workers/p2-bare-url-browser.test.ts`, outside the
frozen folder, so they can change with the page. Captures are in `fletch-evidence:p2-loop/uat/` (private, D-0035). The
asks differ from every tier-2 prompt (T-P2-12, 13, 14).

## Clause by clause

| clause | Muse | fletch | verdict |
|---|---|---|---|
| B-P2-01 a deferred namespace loads once | its calls for the file task were `muse.exec`, `muse.read` x3, no load (step 2b) | T-P2-01 (the recorded requests) | not on the page |
| B-P2-02 a dated operating block, never drawn | "391" and nothing else drawn (step 0, [`step-0-quick.png`][m]) | "391"; neither the block's first line nor `# Runtime envelope` in the thread (UAT step 0, [`step-0-quick.png`][f]); T-P2-02 holds the request | same on the page, under delta 1 |
| B-P2-03 no text before the last tool call; the reply after it | no words while the tool ran; the reply drawn as it is written while the status pill still showed, and the pill gone once it ended (step 1, [`step-1-reply-drawing.png`][m], [`step-1-reply.png`][m]); clause corrected | no bubble while the tool runs; the reply drawn whole when its step ends (UAT step 1, [`step-1-status.png`][f], [`step-1-reply.png`][f]; T-P2-03) | same, under delta 2 (drawn at the step's end, held) |
| B-P2-04 one signal of work, the runtime's | a pill under the avatar, "is working" then "🚋 Searching Wikipedia", "Creating files", "Reporting markdown sizes"; the model says no call of its had a field for them; typing dots; Stop in the composer (steps 1, 2, 2b, [`step-1-status-searching.png`][m], [`step-2-status-reporting.png`][m]); clause corrected | a status line in the thread where the reply will stand, worded by the page's table ("Working" for the fixture tool the table does not name); Stop in the composer; both gone after the turn (UAT step 1, [`step-1-status.png`][f]; T-P2-04) | same, under delta 6 (words by tool, held) |
| B-P2-05 a steer during a turn is answered in one reply | "Change of plan: only report the .md ones." sent mid-task: one reply, all six made, the three .md sizes ([`step-2-one-reply.png`][m]) | the steer drawn at once with Stop still shown; one reply answering the steered task (UAT step 2, [`step-2-steer-sent.png`][f], [`step-2-one-reply.png`][f]; T-P2-05) | same, under delta 3 |
| B-P2-06 a command that outlives its wait is backgrounded | not reproduced: the model raised `yield_ms` to 60000, so `sleep 50` returned directly and one reply came ~55 s later (steps 5, 5b, 5c) | no exec surface; a job's completion wakes the agent (T-P2-06) | not seen on Muse this pass; not on the page |
| B-P2-07 an effect is committed before the reply | "Done, checked it back and it has the three lines." and the file's card ([`step-3-file-card.png`][m]) | the file stored, read back, then the reply with its card (UAT step 3, [`step-3-file-card.png`][f]; T-P2-07) | same |
| B-P2-08 a failure is one plain sentence | "That file doesn't exist in `uat-p2`, so there's no first line to quote."; no card; the row `success: false` (steps 4, 9, [`step-4-failure.png`][m]) | one sentence, no new link or card (UAT step 4, [`step-4-failure.png`][f]); the row `ok: false` (T-P2-08); the model's wording is T-P2-13's | same |
| B-P2-09 refused after a search, by name, with an option | heating: prose, it checked the paired devices and the connectors, two options offered, no card (step 6, [`step-6-refusal.png`][m]) | prose after `tool_search`, no card (UAT step 6, [`step-6-refusal.png`][f]; T-P2-09); the model's judgement is T-P2-14's | same on the page |
| B-P2-10 links and files are markdown, drawn by the client | a titled link is an anchor; a bare URL unfurls into a card (image, title, host); the attached file is a card (preview, name, kind); `runtime.message_attachments` 0 rows (steps 1, 1b, 3, 9, [`step-1b-link-card.png`][m]) | a titled link is an anchor; a bare URL is an anchor (new here: it was plain text; the UAT test asserts only that it is a link, so closing delta 5 needs no gate change); the stored file's link is a card in the bubble (UAT steps 1, 1b, 3, [`step-1b-bare-url.png`][f]; T-P2-10; the URL shapes in `p2-bare-url-browser.test.ts`) | same, under delta 5 (no unfurl) |
| B-P2-11 tool calls are rows, never drawn | no tool row in the thread | none drawn (T-P2-11) | same |
| B-P2-12 a reload draws everything again | the anchor, the link card, the file card, the failure and refusal text; nothing working; a "6 messages ⌄" pill when scrolled up, "18 messages ⌄" at 390 (steps 7, 8, [`step-7-reload-top.png`][m], [`step-8-phone-file-card.png`][m]) | every message, both anchors and the card; no status, no Stop; the same entries, links and idle state at 390 (UAT steps 7, 8, [`step-7-reload-top.png`][f], [`step-8-phone-file-card.png`][f]; T-P2-11); compacted messages are left out (slash step 9) | differs: compacted messages are left out (delta 9, held) |
| B-P2-13 several calls in one step | — | T-P2-01, T-P2-09 | not on the page |
| B-P2-14 "/" lists seven commands, filtered, keyboard and screen reader alike; never a message | seven rows in order, filtered as typed, Enter runs one; no message in the agent's context ([`step-0-slash-list.png`][s], `ui/step-0-dom.md`) | a listbox "Commands" of the seven in the same order, the message box `aria-expanded`; ArrowDown selects /compact; "/st" leaves /status and /stop; Escape closes it (slash step 1, [`slash-1-list.png`][f]); no command drawn or sent (T-P2-16; slash step 7 for /latest and /activity) | same, under delta 14 (fletch's own descriptions) |
| B-P2-15 /stop ends the turn as Stop does; with nothing running, says so | both attempts ended the turn `interrupted` with no reply and nothing drawn, before and after a reload ([`step-2-stopped.png`][s], `answers/step-2.md`); not asked with nothing running | "Nothing to stop" with nothing running; during a held step, Stop is disabled while the turn stops (`m24-2-page.test.ts`, the Stop click /stop calls), then it ends with no reply and "Stopped. Your agent did not finish this." (slash step 6, [`slash-6-stopped.png`][f]; T-P2-17) | same under P15 delta 4 (fletch says Stopped where Muse is silent, kept as stronger) |
| B-P2-16 /compact now, recorded, nothing deleted, said in a sentence | a turn of about 49 s with a short model reply; a manual compaction row; every message still drawn, also after a reload ([`step-5.png`][s], [`step-5-reload.png`][s]) | "Context compacted…" at once, no turn (T-P2-18; the UAT test holds the sentence and the drawn messages, T-P2-18 the folding); the earlier turns marked compacted, no row deleted; the open page keeps drawing them until it next draws from history, and Activity still lists their turns (slash steps 4, 7, 9, [`slash-4-compact.png`][f], [`slash-9-reload.png`][f]; T-P2-18) | differs: no turn (delta 9), and the compacted messages leave the thread at the next redraw (delta 9, held) |
| B-P2-17 /clear at once, no turn, the floor moved, every message kept | "Conversation cleared." at once as an assistant-side bubble; every earlier message kept at both widths and after a reload ([`step-6.png`][s], [`step-6-reload.png`][s]) | "Context cleared. Your agent starts fresh from here; the messages above stay stored in this chat." at once as a centred note, no turn; the next request holds nothing from before it; the note and the messages after the compaction kept after a reload (slash steps 5, 9, [`slash-5-clear.png`][f], [`slash-9-reload.png`][f]; T-P2-19) | differs: compacted messages are left out (delta 9; the note says the messages above "stay stored"); otherwise same under delta 12 (a note, not a bubble) |
| B-P2-18 the agent still reads the earlier chat on request | asked what it knew, it read the whole side chat back with `chat.read_messages` (`answers/step-6.md`) | asked "What did I last ask you to note?", the scripted agent loads `chat` and calls `chat_history`, whose result holds the shed and not the compacted boiler (slash step 5; T-P2-19) | differs: the agent cannot read compacted messages back, where Muse's could (deltas 9 and 12) |
| B-P2-19 /status: a card at once, no turn, no cost | a card under the message within 0.3 s with the model, token totals, context of a 350k window and the usage setting; it survives a reload ([`step-3.png`][s], [`step-3-reload.png`][s]) | a region "Chat status" with its eight rows, no cost, no turn (the UAT test asserts a model, a number, no cost and no turn, and records the rows); gone after a reload (slash steps 2, 9, [`slash-2-status.png`][f]; T-P2-20) | same, under delta 10 (the card is the page's) |
| B-P2-20 /usage on or off, one line, tokens in and out, never a cost | one notice; "<n>k in / <n> out" under each reply; off stops new lines, drawn ones stay until a reload ([`step-4-usage-on.png`][s], [`step-8-usage-off.png`][s]) | "Usage display is on…"; one line "12.7k in / 8 out" under the next reply, named with its exact tokens; off adds no line to the next reply and the drawn one stays (slash step 3, [`slash-3-usage-on.png`][f]; T-P2-21) | same, under delta 11 |
| B-P2-21 /activity and /latest are the page's alone | Activity opens (a bottom sheet at 390); /latest scrolls to the newest message; no event, message or row ([`step-7-activity.png`][s], [`step-7-activity-phone.png`][s], [`step-7-latest.png`][s]) | /latest brings the newest message back on screen; /activity opens the panel on Activity, a sheet at 390; no turn and no message drawn (slash steps 7, 8, [`slash-7-activity.png`][f], [`slash-8-phone-activity.png`][f]; T-P2-22) | same |

## Gaps

- **Where the status sits.** Muse's status sits under the avatar beside typing dots; fletch's sits in the thread where
  the reply will stand, with "Working in the background" beside Stop. Delta 6 holds the words, not the place. fletch's
  to close.
- **A file card as its own item.** Muse draws a file card as its own item with its own React, Reply and More options;
  fletch draws it inside the reply's bubble (still so on main: `thread-work.ts` appends it to the bubble; #332 parted
  only the person's attachments). fletch's to close.
- **A jump pill.** Muse shows "6 messages ⌄" when scrolled up; fletch shows none. fletch's to close.

## Waivers asked

- **The usage caption.** Muse's bubbles carry "78.5k in / 96 out" on this account; fletch draws the line only after
  `/usage on`. Basis: delta 11 (the setting is the person's, off until they turn it on).
- **A command is never a message.** Muse stores /status, /usage and /clear as a message and a reply; fletch draws the
  result and never the command. Basis: delta 8.
- **The command list's roles.** Muse's list is plain rows under a text box; fletch's is a listbox of options under a
  combobox. Basis: B-P2-14 (keyboard and screen reader alike, T-P2-16), arguably better.
- **The thread's role.** Muse's thread is a live log that reads new replies out; fletch's is a region named "Chat
  messages", so a redraw from history is never read out as new messages. Basis: `docs/decisions/log.md`, 2026-12-10.

## What holds it

Tier 1 under vitest on every pull request: T-P2-01 to 11 and 15, and `uat-browser.test.ts`. The tier-2 tasks T-P2-12, 13
and 14 play under the scripted fake (`tier2-fake.test.ts`, `real-model-failure-honest.test.ts`) and on a slot with the
real model by `pnpm evals P2`. Every minefield is planted (`planted.test.ts`, `planted-minefields.test.ts`, and the page
tasks' own tests, which `planted-minefields.test.ts` checks name each one). The graders of T-P2-03 (tier 1) and T-P2-12
held the work acknowledgment B-P1-01 dropped, and T-P2-12's read frames a slot does not serve; #228 re-pointed them
(merged 2026-12-14). The slash commands' tasks T-P2-16 to 22 run in CI with their plants (`test/evals/p2-slash/`).
Drawing compacted messages again, as Muse does, would change T-P2-18's grader and F2's search test, so it is a gate
change of its own if wanted; the UAT test records which compacted messages the thread draws and the agent is sent, and
whether the status card outlives a reload, without asserting either. It finds the thread as a region or a live log, and
its slash case takes fletch's words from the page's `SLASH_TEXT`, finds the status card as what the thread draws next
and a token line by the words Sam reads, and records the Stopped note (P15 delta 4), so adopting Muse's wording or roles
(deltas 10, 11 and 13) needs no change to it. After the notes its scripted model answers from each request, so a
/compact that runs as a turn and replies, Muse's form, passes it too.

[m]: https://github.com/kltdwrds/fletch-evidence/tree/main/p2-loop/uat/muse
[f]: https://github.com/kltdwrds/fletch-evidence/tree/main/p2-loop/uat/fletch
[s]: https://github.com/kltdwrds/fletch-evidence/tree/main/p2-slash-commands-2026-12-10/ui
